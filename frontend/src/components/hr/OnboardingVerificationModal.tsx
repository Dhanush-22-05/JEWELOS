import React, { useState, useEffect } from 'react'
import {
  X,
  CheckCircle2,
  XCircle,
  AlertCircle,
  AlertTriangle,
  FileText,
  Eye,
  Building,
  User,
  Phone,
  Mail,
  CreditCard,
  Calendar,
  Send,
  UserCheck,
  Ban,
  Clock,
  Copy,
  Check,
  MessageSquare,
  RefreshCw,
  Loader2,
  Trash2,
  ExternalLink,
} from 'lucide-react'
import { useAuth } from '@/store/AuthContext'
import {
  useOnboardingDetails,
  useVerifyOnboardingDocument,
  useVerifyOnboardingOverall,
  useRejectOnboardingOverall,
  useHireOnboardedEmployee,
  useSendOnboardingInvite,
  useResendOnboardingInvite,
  useDeleteOnboarding,
  useRetryOnboardingEmail,
  useRetryOnboardingWhatsApp,
  useRecordGoogleFormResponse,
  type EmployeeOnboardingItem,
  type OnboardingDocumentItem,
  type InvitationDeliveryResult,
} from '../../api/hrApi'
import {
  formatDisplayEmail,
  isPlaceholderEmail,
  getEmailStatusLabel,
  getWhatsAppStatusLabel,
  getPhoneVerificationLabel,
  getEmailVerificationLabel,
  getGoogleFormConfiguredLabel,
  getInvitationCreatedLabel,
} from '@/utils/onboardingUtils'

function maskEmail(email: string): string {
  if (!email || !email.includes('@')) return email || ''
  const [user, domain] = email.split('@')
  if (user.length <= 2) return `${user.charAt(0)}***@${domain}`
  return `${user.slice(0, 2)}***@${domain}`
}

function maskPhone(phone: string): string {
  if (!phone || phone.length <= 4) return phone || ''
  return '*'.repeat(phone.length - 4) + phone.slice(-4)
}

interface OnboardingVerificationModalProps {
  onboardingId: string
  isOpen: boolean
  onClose: () => void
}

const REQUIRED_DOC_TYPES = [
  { type: 'PASSPORT_PHOTO', label: 'Passport Photo' },
  { type: 'AADHAAR_FRONT', label: 'Aadhaar Card (Front)' },
  { type: 'AADHAAR_BACK', label: 'Aadhaar Card (Back)' },
  { type: 'PAN_FRONT', label: 'PAN Card (Front)' },
  { type: 'PAN_BACK', label: 'PAN Card (Back)' },
  { type: 'BANK_BOOK', label: 'Bank Passbook / Cheque' },
]

export function OnboardingVerificationModal({ onboardingId, isOpen, onClose }: OnboardingVerificationModalProps) {
  const { hasPermission } = useAuth()
  const { data: record, isLoading, refetch } = useOnboardingDetails(isOpen ? onboardingId : null)

  const verifyDocMutation = useVerifyOnboardingDocument()
  const verifyOverallMutation = useVerifyOnboardingOverall()
  const rejectOverallMutation = useRejectOnboardingOverall()
  const hireMutation = useHireOnboardedEmployee()
  const sendInviteMutation = useSendOnboardingInvite()
  const resendInviteMutation = useResendOnboardingInvite()
  const deleteMutation = useDeleteOnboarding()
  const retryEmailMutation = useRetryOnboardingEmail()
  const retryWhatsAppMutation = useRetryOnboardingWhatsApp()
  const recordGoogleFormMutation = useRecordGoogleFormResponse()

  // Google Form recording state for HR
  const [isRecordingGoogleFormModal, setIsRecordingGoogleFormModal] = useState(false)
  const [hrGoogleFormResponseId, setHrGoogleFormResponseId] = useState('')
  const [recordingGoogleFormLoading, setRecordingGoogleFormLoading] = useState(false)

  // Copy Google Form Link state
  const [copiedGoogleForm, setCopiedGoogleForm] = useState(false)
  const [googleFormCopyFeedback, setGoogleFormCopyFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Deletion modal state
  const [isDeletingApplication, setIsDeletingApplication] = useState(false)

  // Cooldown & Resend status state
  const [cooldownSeconds, setCooldownSeconds] = useState(0)
  const [resendStatus, setResendStatus] = useState<'IDLE' | 'SENDING' | 'SUCCESS' | 'FAILED'>('IDLE')
  const [resendError, setResendError] = useState<string | null>(null)

  // Channel retry states
  const [emailRetryLoading, setEmailRetryLoading] = useState(false)
  const [whatsappRetryLoading, setWhatsappRetryLoading] = useState(false)
  const [emailCooldownSeconds, setEmailCooldownSeconds] = useState(0)
  const [whatsappCooldownSeconds, setWhatsappCooldownSeconds] = useState(0)

  // Timer effects
  useEffect(() => {
    if (cooldownSeconds <= 0) return
    const interval = setInterval(() => {
      setCooldownSeconds(prev => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => clearInterval(interval)
  }, [cooldownSeconds])

  useEffect(() => {
    if (emailCooldownSeconds <= 0) return
    const interval = setInterval(() => {
      setEmailCooldownSeconds(prev => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => clearInterval(interval)
  }, [emailCooldownSeconds])

  useEffect(() => {
    if (whatsappCooldownSeconds <= 0) return
    const interval = setInterval(() => {
      setWhatsappCooldownSeconds(prev => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => clearInterval(interval)
  }, [whatsappCooldownSeconds])

  // Rejection modal state
  const [rejectingDocId, setRejectingDocId] = useState<string | null>(null)
  const [docRejectReason, setDocRejectReason] = useState('')

  // Reject overall state
  const [isRejectingOverall, setIsRejectingOverall] = useState(false)
  const [overallRejectReason, setOverallRejectReason] = useState('')

  // Hiring state
  const [isHiring, setIsHiring] = useState(false)
  const [joiningDate, setJoiningDate] = useState(new Date().toISOString().split('T')[0])

  // Toast / feedback message
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Resend invitation details
  const [resendResult, setResendResult] = useState<{
    token: string
    onboardingLink: string
    fullOnboardingUrl?: string
    tokenExpiresAt?: string
    delivery?: InvitationDeliveryResult
  } | null>(null)
  const [copiedLink, setCopiedLink] = useState(false)

  if (!isOpen) return null

  const handleApproveDoc = async (docId: string) => {
    try {
      setFeedback(null)
      await verifyDocMutation.mutateAsync({
        id: onboardingId,
        docId,
        action: 'APPROVE',
      })
      setFeedback({ type: 'success', text: 'Document approved successfully.' })
      refetch()
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || err.response?.data?.message || 'Failed to approve document.' })
    }
  }

  const handleRejectDoc = async () => {
    if (!rejectingDocId || !docRejectReason.trim()) return
    try {
      setFeedback(null)
      await verifyDocMutation.mutateAsync({
        id: onboardingId,
        docId: rejectingDocId,
        action: 'REJECT',
        rejectionReason: docRejectReason.trim(),
      })
      setRejectingDocId(null)
      setDocRejectReason('')
      setFeedback({ type: 'success', text: 'Document rejected with reason recorded.' })
      refetch()
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || err.response?.data?.message || 'Failed to reject document.' })
    }
  }

  const handleVerifyOverall = async () => {
    try {
      setFeedback(null)
      await verifyOverallMutation.mutateAsync(onboardingId)
      setFeedback({ type: 'success', text: 'Onboarding marked as VERIFIED. Candidate is now eligible for hiring.' })
      refetch()
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || err.response?.data?.message || 'Failed to verify onboarding.' })
    }
  }

  const handleRejectOverall = async () => {
    if (!overallRejectReason.trim()) return
    try {
      setFeedback(null)
      await rejectOverallMutation.mutateAsync({ id: onboardingId, reason: overallRejectReason.trim() })
      setIsRejectingOverall(false)
      setOverallRejectReason('')
      setFeedback({ type: 'success', text: 'Onboarding application rejected.' })
      refetch()
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || err.response?.data?.message || 'Failed to reject onboarding.' })
    }
  }

  const handleHireEmployee = async () => {
    try {
      setFeedback(null)
      await hireMutation.mutateAsync({ id: onboardingId, dateOfJoining: joiningDate })
      setIsHiring(false)
      setFeedback({ type: 'success', text: 'Employee hired successfully! Employee record created in JewelOS.' })
      refetch()
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || err.response?.data?.message || 'Failed to hire employee.' })
    }
  }

  const handleHrRecordGoogleForm = async () => {
    try {
      setRecordingGoogleFormLoading(true)
      setFeedback(null)
      await recordGoogleFormMutation.mutateAsync({
        id: onboardingId,
        responseId: hrGoogleFormResponseId.trim() || undefined,
      })
      setIsRecordingGoogleFormModal(false)
      setHrGoogleFormResponseId('')
      setFeedback({ type: 'success', text: 'Google Form response recorded successfully.' })
      refetch()
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || err.response?.data?.message || 'Failed to record Google Form response.' })
    } finally {
      setRecordingGoogleFormLoading(false)
    }
  }

  const handleSendInvite = async () => {
    if (cooldownSeconds > 0 || sendInviteMutation.isPending) return
    try {
      setResendStatus('SENDING')
      setResendError(null)
      setFeedback(null)
      const res = await sendInviteMutation.mutateAsync({ id: onboardingId })
      setResendResult({
        token: res.token,
        onboardingLink: res.onboardingLink || `/onboarding/${res.token}`,
        fullOnboardingUrl: res.fullOnboardingUrl || `${window.location.origin}/onboarding/${res.token}`,
        tokenExpiresAt: res.tokenExpiresAt,
        delivery: res.delivery,
      })
      setResendStatus('SUCCESS')
      setCooldownSeconds(30)
      setFeedback({
        type: 'success',
        text: 'Invitation dispatched successfully.',
      })
      refetch()
    } catch (err: any) {
      setResendStatus('FAILED')
      const retryAfter = err.retryAfterSeconds || (err.status === 429 ? 30 : 0)
      if (retryAfter > 0) {
        setCooldownSeconds(retryAfter)
      }
      const msg = err.message || err.response?.data?.message || 'Could not send invitation.'
      setResendError(msg)
      setFeedback({ type: 'error', text: msg })
    }
  }

  const handleDeleteApplication = async () => {
    try {
      setFeedback(null)
      await deleteMutation.mutateAsync(onboardingId)
      setIsDeletingApplication(false)
      onClose()
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || err.response?.data?.message || 'Failed to delete application.' })
      setIsDeletingApplication(false)
    }
  }

  const handleResendInvite = async () => {
    if (cooldownSeconds > 0 || resendInviteMutation.isPending) return
    try {
      setResendStatus('SENDING')
      setResendError(null)
      setFeedback(null)
      const res = await resendInviteMutation.mutateAsync(onboardingId)
      setResendResult({
        token: res.token,
        onboardingLink: res.onboardingLink || `/onboarding/${res.token}`,
        fullOnboardingUrl: res.fullOnboardingUrl || `${window.location.origin}/onboarding/${res.token}`,
        tokenExpiresAt: res.tokenExpiresAt,
        delivery: res.delivery,
      })
      setResendStatus('SUCCESS')
      setCooldownSeconds(30)
      setFeedback({
        type: 'success',
        text: 'Invitation regenerated successfully.',
      })
      refetch()
    } catch (err: any) {
      setResendStatus('FAILED')
      const retryAfter = err.retryAfterSeconds || (err.status === 429 ? 30 : 0)
      if (retryAfter > 0) {
        setCooldownSeconds(retryAfter)
      }
      const msg = err.message || err.response?.data?.message || 'Could not resend invitation.'
      setResendError(msg)
      setFeedback({ type: 'error', text: msg })
    }
  }

  const handleRetryEmail = async () => {
    if (emailCooldownSeconds > 0 || emailRetryLoading) return
    try {
      setEmailRetryLoading(true)
      setFeedback(null)
      const activeToken = resendResult?.token
      const res = await retryEmailMutation.mutateAsync({ id: onboardingId, token: activeToken })
      setResendResult(prev => ({
        token: res.token,
        onboardingLink: res.onboardingLink,
        fullOnboardingUrl: res.fullOnboardingUrl,
        tokenExpiresAt: res.tokenExpiresAt,
        delivery: {
          email: res.delivery,
          whatsapp: prev?.delivery?.whatsapp || {
            channel: 'whatsapp',
            status: (record?.whatsappDeliveryStatus as any) || 'PENDING',
          },
        },
      }))
      setEmailCooldownSeconds(15)
      setFeedback({
        type: res.delivery.status === 'SENT' ? 'success' : 'error',
        text: res.delivery.status === 'SENT' ? 'Email invitation sent successfully.' : (res.delivery.message || 'Email delivery retry complete.'),
      })
      refetch()
    } catch (err: any) {
      const retryAfter = err.retryAfterSeconds || (err.status === 429 ? 15 : 0)
      if (retryAfter > 0) setEmailCooldownSeconds(retryAfter)
      setFeedback({ type: 'error', text: err.message || 'Failed to retry email delivery.' })
    } finally {
      setEmailRetryLoading(false)
    }
  }

  const handleRetryWhatsApp = async () => {
    if (whatsappCooldownSeconds > 0 || whatsappRetryLoading) return
    try {
      setWhatsappRetryLoading(true)
      setFeedback(null)
      const activeToken = resendResult?.token
      const res = await retryWhatsAppMutation.mutateAsync({ id: onboardingId, token: activeToken })
      setResendResult(prev => ({
        token: res.token,
        onboardingLink: res.onboardingLink,
        fullOnboardingUrl: res.fullOnboardingUrl,
        tokenExpiresAt: res.tokenExpiresAt,
        delivery: {
          email: prev?.delivery?.email || {
            channel: 'email',
            status: (record?.emailDeliveryStatus as any) || 'PENDING',
          },
          whatsapp: res.delivery,
        },
      }))
      setWhatsappCooldownSeconds(15)
      const isSuccess = res.delivery.status === 'SENT' || res.delivery.status === 'SENT_TO_PROVIDER'
      setFeedback({
        type: isSuccess ? 'success' : 'error',
        text: isSuccess
          ? (res.delivery.message || 'WhatsApp invitation dispatched to provider.')
          : (res.delivery.message || 'WhatsApp delivery retry complete.'),
      })
      refetch()
    } catch (err: any) {
      const retryAfter = err.retryAfterSeconds || (err.status === 429 ? 15 : 0)
      if (retryAfter > 0) setWhatsappCooldownSeconds(retryAfter)
      setFeedback({ type: 'error', text: err.message || 'Failed to retry WhatsApp delivery.' })
    } finally {
      setWhatsappRetryLoading(false)
    }
  }

  const handleCopyLink = async (url: string) => {
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      setCopiedLink(true)
      const successMsg = 'Employee Onboarding Form link copied to clipboard.'
      setGoogleFormCopyFeedback({ type: 'success', text: successMsg })
      setFeedback({ type: 'success', text: successMsg })
      setTimeout(() => {
        setCopiedLink(false)
        setGoogleFormCopyFeedback(null)
      }, 2500)
    } catch {
      const errMsg = 'Failed to copy Onboarding Form link to clipboard.'
      setGoogleFormCopyFeedback({ type: 'error', text: errMsg })
      setFeedback({ type: 'error', text: errMsg })
    }
  }

  const isValidFormUrlFormat = (urlToCheck: string | null | undefined): boolean => {
    if (!urlToCheck || /YOUR_FORM_ID|<FORM_ID>|REPLACE_WITH/i.test(urlToCheck)) return false
    try {
      const parsed = new URL(urlToCheck)
      return (
        parsed.protocol === 'https:' ||
        (parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'))
      )
    } catch {
      return false
    }
  }

  const docs: OnboardingDocumentItem[] = record?.documents || []
  const allDocsApproved = REQUIRED_DOC_TYPES.every(rt =>
    docs.some((d: OnboardingDocumentItem) => d.documentType === rt.type && d.status === 'APPROVED'),
  )
  const isVerified = record?.verificationStatus === 'VERIFIED'
  const isHired = record?.status === 'HIRED'

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-hidden">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-4xl max-h-[90vh] h-[90vh] flex flex-col shadow-2xl overflow-hidden relative">
        {/* Modal Header */}
        <div className="p-6 border-b border-slate-800 flex items-center justify-between bg-slate-950 shrink-0 sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white flex flex-wrap items-center gap-2">
                Candidate Verification Workspace
                {record && (
                  <span
                    className={`text-xs px-2.5 py-0.5 rounded-full font-semibold border ${
                      record.status === 'CORRECTION_REQUIRED'
                        ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                        : record.status === 'RESUBMITTED'
                        ? 'bg-sky-500/10 text-sky-400 border-sky-500/30'
                        : record.status === 'CORRECTIONS_IN_PROGRESS'
                        ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                        : record.status === 'VERIFIED'
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                        : record.status === 'HIRED'
                        ? 'bg-purple-500/10 text-purple-400 border-purple-500/30'
                        : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                    }`}
                  >
                    {record.status.replace(/_/g, ' ')}
                  </span>
                )}
                {record && (record.correctionRound ?? 0) > 0 && (
                  <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                    <RefreshCw className="w-3 h-3" /> Round {record.correctionRound}
                  </span>
                )}
              </h2>
              <p className="text-xs text-slate-400">Review candidate credentials, verify submitted documents, and finalize hiring.</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg border border-slate-800 hover:bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 min-h-0 text-slate-200 text-sm overscroll-contain">
          {isLoading ? (
            <div className="py-12 text-center text-slate-400">Loading candidate details...</div>
          ) : !record ? (
            <div className="py-12 text-center text-rose-400">Failed to load onboarding details.</div>
          ) : (
            <>
              {feedback && !resendResult && (
                <div
                  className={`p-3.5 rounded-xl border flex items-center gap-2.5 text-xs font-medium ${
                    feedback.type === 'success'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                  }`}
                >
                  {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                  <span>{feedback.text}</span>
                </div>
              )}

              {/* Dedicated Invitation Delivery Channels Workspace Card (Always Visible) */}
              {(() => {
                const activeEmailStatus = resendResult?.delivery?.email?.status || record.emailDeliveryStatus || 'PENDING'
                const activeWhatsappStatus = resendResult?.delivery?.whatsapp?.status || record.whatsappDeliveryStatus || 'PENDING'
                
                const latestEmailLog = record.auditLogs?.find(
                  (l: any) => l.action === 'EMAIL_DELIVERY_RETRIED' || (l.action === 'INVITATION_DISPATCHED' && l.details?.emailStatus === 'FAILED')
                )
                const latestWaLog = record.auditLogs?.find(
                  (l: any) => l.action === 'WHATSAPP_DELIVERY_RETRIED' || (l.action === 'INVITATION_DISPATCHED' && l.details?.whatsappStatus === 'FAILED')
                )

                const activeEmailMessage = resendResult?.delivery?.email?.message || (latestEmailLog?.details as any)?.message
                const activeWhatsappMessage = resendResult?.delivery?.whatsapp?.message || (latestWaLog?.details as any)?.message
                const activeRecipientEmail = resendResult?.delivery?.email?.recipient || (isPlaceholderEmail(record.email) ? 'No email address provided' : maskEmail(record.email))
                const activeRecipientPhone = resendResult?.delivery?.whatsapp?.recipient || maskPhone(record.phone)

                return (
                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 space-y-3 shadow-lg">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-2">
                        <Send className="w-4 h-4" /> Invitation Delivery Channels
                      </h3>
                      <div className="flex flex-wrap items-center gap-2">
                        {resendResult && (
                          <span className="text-[10px] text-amber-400 font-semibold px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/20">
                            Token Regenerated
                          </span>
                        )}
                        {record.invitationSentAt && (
                          <span className="text-[10px] text-slate-500">
                            Dispatched: {new Date(record.invitationSentAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      {/* Email Delivery Card */}
                      <div className={`rounded-xl p-3.5 border flex flex-col justify-between space-y-2 ${
                        activeEmailStatus === 'SENT'
                          ? 'bg-emerald-950/20 border-emerald-500/30 text-emerald-300'
                          : activeEmailStatus === 'FAILED'
                          ? 'bg-rose-950/20 border-rose-500/30 text-rose-300'
                          : 'bg-slate-900/80 border-slate-800 text-slate-300'
                      }`}>
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 font-semibold text-slate-200">
                              <Mail className="w-4 h-4 text-amber-400" /> Email Channel
                            </div>
                            <div>
                              {activeEmailStatus === 'SENT' ? (
                                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Email invitation: Sent
                                </span>
                              ) : activeEmailStatus === 'NOT_CONFIGURED' ? (
                                <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/30 flex items-center gap-1">
                                  <AlertTriangle className="w-3.5 h-3.5" /> Email invitation: Not configured
                                </span>
                              ) : activeEmailStatus === 'FAILED' ? (
                                <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-500/20 text-rose-400 border border-rose-500/40 flex items-center gap-1">
                                  <XCircle className="w-3.5 h-3.5" /> Email invitation: Failed
                                </span>
                              ) : (
                                <span className="px-2.5 py-1 rounded-full text-[11px] text-slate-400 bg-slate-800 border border-slate-700 flex items-center gap-1">
                                  <Clock className="w-3 h-3" /> Email invitation: Pending
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="text-[11px] text-slate-400 pt-1.5">
                            {isPlaceholderEmail(record.email) ? (
                              <span className="text-slate-400 italic">No email address provided — email delivery disabled.</span>
                            ) : activeEmailStatus === 'SENT' ? (
                              <span>Invitation delivered to <strong className="text-white">{activeRecipientEmail}</strong></span>
                            ) : activeEmailStatus === 'NOT_CONFIGURED' ? (
                              <span>Email credentials not configured in backend .env.</span>
                            ) : activeEmailStatus === 'FAILED' ? (
                              <span className="text-rose-400 break-words leading-relaxed">{activeEmailMessage || 'Failed to dispatch email invitation to recipient.'}</span>
                            ) : (
                              <span>Pending dispatch — click Send Invitation Link.</span>
                            )}
                          </div>
                        </div>

                        {!isHired && !isPlaceholderEmail(record.email) && (
                          <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                            <span className="text-[10px] text-slate-500">
                              {emailCooldownSeconds > 0 ? `Retry cooldown: ${emailCooldownSeconds}s` : 'Deliver via SMTP / Gmail'}
                            </span>
                            <button
                              type="button"
                              disabled={emailRetryLoading || emailCooldownSeconds > 0}
                              onClick={handleRetryEmail}
                              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-amber-300 font-semibold flex items-center gap-1 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {emailRetryLoading ? (
                                <>
                                  <Loader2 className="w-3 h-3 animate-spin" /> Retrying…
                                </>
                              ) : (
                                <>
                                  <RefreshCw className="w-3 h-3" /> Retry Email
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>

                      {/* WhatsApp Delivery Card */}
                      <div className={`rounded-xl p-3.5 border flex flex-col justify-between space-y-2 ${
                        activeWhatsappStatus === 'SENT'
                          ? 'bg-emerald-950/20 border-emerald-500/30 text-emerald-300'
                          : activeWhatsappStatus === 'SENT_TO_PROVIDER'
                          ? 'bg-sky-950/20 border-sky-500/30 text-sky-300'
                          : activeWhatsappStatus === 'SANDBOX_RECIPIENT_REQUIRED'
                          ? 'bg-amber-950/30 border-amber-500/40 text-amber-300'
                          : activeWhatsappStatus === 'TRIAL_NOT_CONFIGURED' || activeWhatsappStatus === 'NOT_CONFIGURED'
                          ? 'bg-amber-950/20 border-amber-500/30 text-amber-300'
                          : activeWhatsappStatus === 'FAILED'
                          ? 'bg-rose-950/20 border-rose-500/30 text-rose-300'
                          : activeWhatsappStatus === 'WAITING_MANUAL_SEND'
                          ? 'bg-amber-950/20 border-amber-500/30 text-amber-300'
                          : 'bg-slate-900/80 border-slate-800 text-slate-300'
                      }`}>
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 font-semibold text-slate-200">
                              <MessageSquare className="w-4 h-4 text-emerald-400" /> WhatsApp Channel
                            </div>
                            <div>
                              {activeWhatsappStatus === 'SENT' ? (
                                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5" /> WhatsApp invitation: Sent
                                </span>
                              ) : activeWhatsappStatus === 'SENT_TO_PROVIDER' ? (
                                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-500/20 text-sky-400 border border-sky-500/40 flex items-center gap-1">
                                  <Send className="w-3.5 h-3.5" /> WhatsApp invitation: Sent to provider
                                </span>
                              ) : activeWhatsappStatus === 'SANDBOX_RECIPIENT_REQUIRED' ? (
                                <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1">
                                  <AlertTriangle className="w-3.5 h-3.5" /> WhatsApp invitation: Sandbox recipient required
                                </span>
                              ) : activeWhatsappStatus === 'TRIAL_NOT_CONFIGURED' ? (
                                <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30 flex items-center gap-1">
                                  <AlertTriangle className="w-3.5 h-3.5" /> WhatsApp invitation: Trial not configured
                                </span>
                              ) : activeWhatsappStatus === 'WAITING_MANUAL_SEND' ? (
                                <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5" /> WhatsApp invitation: Awaiting manual send
                                </span>
                              ) : activeWhatsappStatus === 'NOT_CONFIGURED' ? (
                                <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/30 flex items-center gap-1">
                                  <AlertTriangle className="w-3.5 h-3.5" /> WhatsApp invitation: Not configured
                                </span>
                              ) : activeWhatsappStatus === 'FAILED' ? (
                                <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-500/20 text-rose-400 border border-rose-500/40 flex items-center gap-1">
                                  <XCircle className="w-3.5 h-3.5" /> WhatsApp invitation: Failed
                                </span>
                              ) : (
                                <span className="px-2.5 py-1 rounded-full text-[11px] text-slate-400 bg-slate-800 border border-slate-700 flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5" /> WhatsApp invitation: Pending
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="text-[11px] text-slate-400 pt-1.5">
                            {activeWhatsappStatus === 'SENT' ? (
                              <span>
                                {activeWhatsappMessage || (
                                  <>Invitation confirmed delivered to <strong className="text-white">{activeRecipientPhone}</strong></>
                                )}
                              </span>
                            ) : activeWhatsappStatus === 'SENT_TO_PROVIDER' ? (
                              <span className="text-sky-300 font-medium">
                                {activeWhatsappMessage || (
                                  <>Accepted by Twilio Sandbox for <strong className="text-white">{activeRecipientPhone}</strong> (pending handset delivery).</>
                                )}
                              </span>
                            ) : activeWhatsappStatus === 'SANDBOX_RECIPIENT_REQUIRED' ? (
                              <span className="text-amber-300 font-medium">
                                {activeWhatsappMessage || (
                                  <>Recipient (<strong className="text-white">{activeRecipientPhone}</strong>) must join the Twilio Sandbox. Send your join code to +1 415 523 8886 on WhatsApp.</>
                                )}
                              </span>
                            ) : activeWhatsappStatus === 'TRIAL_NOT_CONFIGURED' ? (
                              <span>{activeWhatsappMessage || 'Twilio WhatsApp Sandbox trial credentials not configured in backend .env.'}</span>
                            ) : activeWhatsappStatus === 'WAITING_MANUAL_SEND' ? (
                              <span className="text-amber-300 font-medium">
                                WhatsApp chat opened in a new tab. Review the message and press Send to deliver it.
                              </span>
                            ) : activeWhatsappStatus === 'NOT_CONFIGURED' ? (
                              <span>{activeWhatsappMessage || 'WhatsApp credentials not configured in backend .env.'}</span>
                            ) : activeWhatsappStatus === 'FAILED' ? (
                              <div className="space-y-1">
                                <span className="text-rose-400 break-words leading-relaxed block">
                                  {activeWhatsappMessage || 'Failed to dispatch WhatsApp message via Twilio.'}
                                </span>
                              </div>
                            ) : (
                              <span>Pending dispatch — click Send Invitation Link.</span>
                            )}
                          </div>
                        </div>

                        {!isHired && (
                          <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                            <span className="text-[10px] text-slate-500">
                              {whatsappCooldownSeconds > 0 ? `Retry cooldown: ${whatsappCooldownSeconds}s` : 'Deliver via Twilio WhatsApp Sandbox (Free Testing)'}
                            </span>
                            <button
                              type="button"
                              disabled={whatsappRetryLoading || whatsappCooldownSeconds > 0}
                              onClick={handleRetryWhatsApp}
                              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-emerald-300 font-semibold flex items-center gap-1 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {whatsappRetryLoading ? (
                                <>
                                  <Loader2 className="w-3 h-3 animate-spin" /> Retrying…
                                </>
                              ) : (
                                <>
                                  <RefreshCw className="w-3 h-3" /> Retry WhatsApp
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Single Unified Employee Onboarding Form Link Card */}
                    {!isHired && (() => {
                      const activePortalUrl =
                        resendResult?.fullOnboardingUrl ||
                        (resendResult?.onboardingLink ? `${window.location.origin}${resendResult.onboardingLink}` : null) ||
                        (record as any)?.onboardingPortalUrl ||
                        ((record as any)?.tokenHash ? `${window.location.origin}/onboarding/${(record as any).tokenHash}` : null) ||
                        ''

                      const rawGoogleUrl = record?.googleFormUrl?.trim()
                      const hasRealGoogleForm = Boolean(
                        rawGoogleUrl &&
                        !/YOUR_FORM_ID|<FORM_ID>|REPLACE_WITH/i.test(rawGoogleUrl) &&
                        isValidFormUrlFormat(rawGoogleUrl)
                      )
                      const isGoogleFormConfigured = Boolean(record?.googleFormConfigured && hasRealGoogleForm)
                      const expiryDate = resendResult?.tokenExpiresAt || record?.tokenExpiresAt

                      return (
                        <div className="mt-3 p-3.5 rounded-xl border border-slate-800 bg-slate-900/90 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <FileText className="w-4 h-4 text-amber-400 shrink-0" />
                              <span className="font-semibold text-slate-200 text-xs">
                                Employee Onboarding Form Link
                              </span>
                            </div>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold flex items-center gap-1 ${
                              isGoogleFormConfigured
                                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                : 'bg-slate-800 text-slate-400 border border-slate-700'
                            }`}>
                              {isGoogleFormConfigured ? (
                                <>
                                  <CheckCircle2 className="w-3 h-3" /> Google Form link: Configured
                                </>
                              ) : (
                                <>
                                  <AlertTriangle className="w-3 h-3" /> Google Form link: Not configured
                                </>
                              )}
                            </span>
                          </div>

                          <div className="text-[11px] font-mono bg-slate-950/80 text-slate-300 px-3 py-1.5 rounded border border-slate-800 break-all select-all">
                            {activePortalUrl || 'No active onboarding link generated yet.'}
                          </div>

                          {googleFormCopyFeedback && (
                            <div className={`text-[11px] px-2.5 py-1.5 rounded flex items-center gap-1.5 ${
                              googleFormCopyFeedback.type === 'success'
                                ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-300'
                                : 'bg-rose-500/10 border border-rose-500/30 text-rose-300'
                            }`}>
                              {googleFormCopyFeedback.type === 'success' ? (
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                              ) : (
                                <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-400" />
                              )}
                              <span>{googleFormCopyFeedback.text}</span>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1">
                              <span>Copy or open the employee onboarding form link to share with the employee.</span>
                              {expiryDate && (
                                <span className="text-[10px] text-slate-500 flex items-center gap-1">
                                  <Clock className="w-3 h-3" /> Valid until: {new Date(expiryDate).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              {isGoogleFormConfigured && rawGoogleUrl && (
                                <a
                                  href={rawGoogleUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-blue-300 border border-slate-700 font-semibold text-xs flex items-center gap-1.5 transition-all"
                                >
                                  <ExternalLink className="w-3.5 h-3.5 text-blue-400" /> Open Google Form
                                </a>
                              )}
                              {activePortalUrl && (
                                <a
                                  href={activePortalUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold text-xs flex items-center gap-1.5 transition-all"
                                >
                                  <Eye className="w-3.5 h-3.5 text-amber-400" /> Open Form
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => handleCopyLink(activePortalUrl)}
                                disabled={!activePortalUrl}
                                className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold text-xs flex items-center gap-1.5 shadow-md shadow-amber-600/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {copiedLink ? (
                                  <>
                                    <Check className="w-3.5 h-3.5" /> Copied Form Link
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" /> Copy Form Link
                                  </>
                                )}
                              </button>
                            </div>
                          </div>

                          {/* Google Form Submission Status */}
                          <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[11px] text-slate-400">Google Form Response:</span>
                              {record.googleFormSubmitted ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3" /> Received ✓
                                  {record.googleFormResponseId && (
                                    <span className="font-mono text-[9px] text-emerald-300">({record.googleFormResponseId})</span>
                                  )}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/30 flex items-center gap-1">
                                  <Clock className="w-3 h-3" /> Awaiting Submission
                                </span>
                              )}
                              {record.googleFormSubmittedAt && (
                                <span className="text-[10px] text-slate-500">
                                  Recorded: {new Date(record.googleFormSubmittedAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                                </span>
                              )}
                            </div>
                            {!isHired && !record.googleFormSubmitted && (
                              <button
                                type="button"
                                onClick={() => setIsRecordingGoogleFormModal(true)}
                                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-amber-300 font-semibold border border-slate-700 flex items-center gap-1 transition-colors"
                              >
                                <Check className="w-3 h-3" /> Record Form Response
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    })()}
                  </div>
                )
              })()}

              {/* 1. Personal & Contact Information */}
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-4">
                <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-2">
                  <User className="w-4 h-4" /> Personal & Contact Information
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-xs">
                  <div>
                    <span className="text-slate-500 block">Full Name</span>
                    <span className="text-white font-medium text-sm">{record.name}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Department</span>
                    <span className="text-white font-medium">{record.department?.name || 'N/A'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Designation</span>
                    <span className="text-white font-medium text-amber-400">{record.designation?.name || 'N/A'}</span>
                  </div>

                  {/* Email Address */}
                  <div>
                    <span className="text-slate-500 block">Email Address</span>
                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                      {isPlaceholderEmail(record.email) ? (
                        <span className="text-slate-400 italic">No email address provided</span>
                      ) : (
                        <span className="text-white font-medium">{record.email}</span>
                      )}
                      {isPlaceholderEmail(record.email) ? (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                          No email address provided
                        </span>
                      ) : record.emailVerified ? (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-0.5">
                          <CheckCircle2 className="w-2.5 h-2.5" /> Email address: Verified
                        </span>
                      ) : (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-400 border border-rose-500/20">
                          Email address: Not verified
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] mt-1.5 flex items-center gap-1">
                      <span className="text-slate-500">Delivery:</span>
                      {(() => {
                        const emailStatus = resendResult?.delivery?.email?.status || record.emailDeliveryStatus
                        return emailStatus === 'SENT' ? (
                          <span className="text-emerald-400 font-semibold flex items-center gap-0.5">
                            <CheckCircle2 className="w-3 h-3" /> Email invitation: Sent
                          </span>
                        ) : emailStatus === 'NOT_CONFIGURED' ? (
                          <span className="text-amber-400 font-medium flex items-center gap-0.5">
                            <AlertTriangle className="w-3 h-3" /> Email invitation: Not configured
                          </span>
                        ) : emailStatus === 'FAILED' ? (
                          <span className="text-rose-400 font-medium flex items-center gap-0.5">
                            <XCircle className="w-3 h-3" /> Email invitation: Failed
                          </span>
                        ) : (
                          <span className="text-slate-400 flex items-center gap-0.5">
                            <Clock className="w-3 h-3" /> Email invitation: Pending
                          </span>
                        )
                      })()}
                    </div>
                  </div>

                  {/* Phone Number */}
                  <div>
                    <span className="text-slate-500 block">Phone Number</span>
                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span className="text-white font-medium">{record.phone}</span>
                      {record.phoneVerified ? (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-0.5">
                          <CheckCircle2 className="w-2.5 h-2.5" /> Phone number: Verified
                        </span>
                      ) : (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-400 border border-rose-500/20">
                          Phone number: Not verified
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] mt-1.5 flex items-center gap-1">
                      <span className="text-slate-500">Delivery:</span>
                      {(() => {
                        const waStatus = resendResult?.delivery?.whatsapp?.status || record.whatsappDeliveryStatus
                        return waStatus === 'SENT' ? (
                          <span className="text-emerald-400 font-semibold flex items-center gap-0.5">
                            <CheckCircle2 className="w-3 h-3" /> WhatsApp invitation: Sent
                          </span>
                        ) : waStatus === 'WAITING_MANUAL_SEND' ? (
                          <span className="text-amber-300 font-medium flex items-center gap-0.5">
                            <Clock className="w-3 h-3" /> WhatsApp invitation: Awaiting manual send
                          </span>
                        ) : waStatus === 'NOT_CONFIGURED' ? (
                          <span className="text-amber-400 font-medium flex items-center gap-0.5">
                            <AlertTriangle className="w-3 h-3" /> WhatsApp invitation: Not configured
                          </span>
                        ) : waStatus === 'FAILED' ? (
                          <span className="text-rose-400 font-medium flex items-center gap-0.5">
                            <XCircle className="w-3 h-3" /> WhatsApp invitation: Failed
                          </span>
                        ) : (
                          <span className="text-slate-400 flex items-center gap-0.5">
                            <Clock className="w-3 h-3" /> WhatsApp invitation: Pending
                          </span>
                        )
                      })()}
                    </div>
                  </div>

                  {/* Invitation Created */}
                  <div>
                    <span className="text-slate-500 block">Invitation Created</span>
                    <div className="mt-0.5">
                      <span className="text-slate-300 font-medium">
                        {getInvitationCreatedLabel(record.createdAt)}
                      </span>
                    </div>
                  </div>

                  {/* Google Form Link */}
                  <div>
                    <span className="text-slate-500 block">Google Form Link</span>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                      {record.googleFormConfigured ? (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1 font-medium">
                          <CheckCircle2 className="w-3 h-3" /> Google Form link: Configured
                        </span>
                      ) : (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 flex items-center gap-1 font-medium">
                          <AlertTriangle className="w-3 h-3" /> Google Form link: Not configured
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. Documents Verification Table */}
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-2">
                    <FileText className="w-4 h-4" /> Submitted Documents (6 Required)
                  </h3>
                  <span className="text-xs text-slate-400">
                    Approved:{' '}
                    <span className="text-emerald-400 font-bold">
                      {docs.filter((d: OnboardingDocumentItem) => d.status === 'APPROVED').length} / {REQUIRED_DOC_TYPES.length}
                    </span>
                  </span>
                </div>

                {/* Correction Status Alerts for HR */}
                {(record.status === 'CORRECTION_REQUIRED' || record.status === 'CORRECTIONS_IN_PROGRESS') && (
                  <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-3.5 flex items-start gap-3 text-xs">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-rose-300">
                        Correction Round {record.correctionRound || 1} in Progress
                      </span>
                      <p className="text-rose-200/80 mt-0.5">
                        Candidate has been requested to submit corrections on rejected documents. Portal is open for re-uploading rejected items.
                      </p>
                    </div>
                  </div>
                )}
                {record.status === 'RESUBMITTED' && (
                  <div className="bg-sky-500/10 border border-sky-500/30 rounded-xl p-3.5 flex items-start gap-3 text-xs">
                    <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-sky-300">
                        Corrections Resubmitted (Round {record.correctionRound || 1}) — Action Required
                      </span>
                      <p className="text-sky-200/80 mt-0.5">
                        Candidate has re-uploaded requested documents. Review each updated document below and click Approve or Reject.
                      </p>
                    </div>
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-900 border-b border-slate-800 text-slate-400 font-semibold uppercase">
                      <tr>
                        <th className="py-2.5 px-3">Document Type</th>
                        <th className="py-2.5 px-3">File Info</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {REQUIRED_DOC_TYPES.map(reqDoc => {
                        const doc = docs.find((d: OnboardingDocumentItem) => d.documentType === reqDoc.type)
                        return (
                          <tr key={reqDoc.type} className="hover:bg-slate-900/50">
                            <td className="py-3 px-3 font-medium text-white">
                              {reqDoc.label}
                              {doc && (
                                <span className="text-[10px] text-slate-500 block">
                                  v{doc.version} {doc.correctionRound ? `• Round ${doc.correctionRound}` : ''}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-slate-300">
                              {doc ? (
                                <div>
                                  <div className="truncate max-w-[160px]">{doc.fileName}</div>
                                  <div className="text-[10px] text-slate-500">{Math.round(doc.fileSize / 1024)} KB</div>
                                </div>
                              ) : (
                                <span className="text-slate-500 italic">Not submitted</span>
                              )}
                            </td>
                            <td className="py-3 px-3">
                              {doc ? (
                                <div>
                                  <span
                                    className={`px-2 py-0.5 rounded-full font-semibold text-[10px] border inline-block ${
                                      doc.status === 'APPROVED'
                                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                                        : doc.status === 'REJECTED'
                                        ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                                        : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                                    }`}
                                  >
                                    {doc.status}
                                  </span>
                                  {doc.rejectionReason && (
                                    <p className="text-[10px] text-rose-400 mt-1">{doc.rejectionReason}</p>
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-600">-</span>
                              )}
                            </td>
                            <td className="py-3 px-3">
                              {doc && (
                                <div className="flex items-center gap-1.5">
                                  <a
                                    href={`/api/v1/employees/onboarding/${onboardingId}/documents/${doc.id}/file`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-medium flex items-center gap-1"
                                  >
                                    <Eye className="w-3 h-3" /> View
                                  </a>
                                  {!isHired && (
                                    <>
                                      <button
                                        type="button"
                                        disabled={doc.status === 'APPROVED'}
                                        onClick={() => handleApproveDoc(doc.id)}
                                        className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-[11px] font-semibold"
                                      >
                                        Approve
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setRejectingDocId(doc.id)}
                                        className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold"
                                      >
                                        Reject
                                      </button>
                                    </>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 3. Bank Details Section */}
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-4">
                <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-2">
                  <CreditCard className="w-4 h-4" /> Bank Account Details
                </h3>
                {record.bankDetails ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-xs">
                    <div>
                      <span className="text-slate-500 block">Account Holder</span>
                      <span className="text-white font-medium">{record.bankDetails.accountHolderName}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Account Number</span>
                      <span className="text-white font-mono font-medium">{record.bankDetails.maskedAccountNumber}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">IFSC Code</span>
                      <span className="text-white font-mono font-medium text-amber-400">{record.bankDetails.ifscCode}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Bank Name</span>
                      <span className="text-slate-300 font-medium">{record.bankDetails.bankName || 'N/A'}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Branch</span>
                      <span className="text-slate-300 font-medium">{record.bankDetails.branchName || 'N/A'}</span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 italic">No bank details submitted yet.</p>
                )}
              </div>

              {/* 4. Audit History */}
              {record.auditLogs && record.auditLogs.length > 0 && (
                <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
                  <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2">
                    <Clock className="w-4 h-4" /> Audit History
                  </h3>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto text-xs">
                    {record.auditLogs.map((log: { id: string; action: string; reason?: string | null; createdAt: string }) => (
                      <div key={log.id} className="flex items-center justify-between text-slate-400 py-1 border-b border-slate-900">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-200">{log.action}</span>
                          {log.reason && <span className="text-rose-400 text-[11px]">({log.reason})</span>}
                        </div>
                        <span className="text-[11px] text-slate-500">{new Date(log.createdAt).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Modal Footer / Action Buttons */}
        <div className="p-4 border-t border-slate-800 bg-slate-950 shrink-0 sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 shadow-lg">
          {/* Left Action / Status Area */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2.5">
            {record?.status === 'REJECTED' ? (
              <span className="text-xs font-semibold text-rose-400 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/20">
                <Ban className="w-4 h-4" /> Application Rejected
              </span>
            ) : isHired ? (
              <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                <CheckCircle2 className="w-4 h-4" /> Hired on {new Date(record?.hiredAt || '').toLocaleDateString()}
              </span>
            ) : !record?.invitationSentAt ? (
              <>
                <button
                  type="button"
                  onClick={handleSendInvite}
                  disabled={sendInviteMutation.isPending || cooldownSeconds > 0}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-amber-500/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Send className="w-3.5 h-3.5" />
                  {sendInviteMutation.isPending ? 'Sending invitation…' : 'Send Invitation Link'}
                </button>

                <div className="text-[11px] font-medium flex items-center gap-1.5">
                  {sendInviteMutation.isPending ? (
                    <span className="text-amber-400 flex items-center gap-1">
                      <Loader2 className="w-3 h-3 animate-spin" /> Sending invitation…
                    </span>
                  ) : cooldownSeconds > 0 ? (
                    <span className="text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Send available in {cooldownSeconds} seconds
                    </span>
                  ) : resendStatus === 'FAILED' ? (
                    <span className="text-rose-400 flex items-center gap-1 cursor-help" title={resendError || 'Send request failed'}>
                      <AlertCircle className="w-3.5 h-3.5" /> Could not send invitation. See details.
                    </span>
                  ) : resendStatus === 'SUCCESS' ? (
                    <span className="text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Invitation sent
                    </span>
                  ) : (
                    <span className="text-slate-400">Ready to send invitation</span>
                  )}
                </div>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleResendInvite}
                  disabled={resendInviteMutation.isPending || cooldownSeconds > 0}
                  className="px-4 py-2 rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Send className="w-3.5 h-3.5 text-amber-400" />
                  {resendInviteMutation.isPending ? 'Sending invitation…' : 'Resend Invitation Link'}
                </button>

                <div className="text-[11px] font-medium flex items-center gap-1.5">
                  {resendInviteMutation.isPending ? (
                    <span className="text-amber-400 flex items-center gap-1">
                      <Loader2 className="w-3 h-3 animate-spin" /> Sending invitation…
                    </span>
                  ) : cooldownSeconds > 0 ? (
                    <span className="text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Resend available in {cooldownSeconds} seconds
                    </span>
                  ) : resendStatus === 'FAILED' ? (
                    <span className="text-rose-400 flex items-center gap-1 cursor-help" title={resendError || 'Resend request failed'}>
                      <AlertCircle className="w-3.5 h-3.5" /> Could not resend invitation. See details.
                    </span>
                  ) : resendStatus === 'SUCCESS' ? (
                    <span className="text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Resend invitation
                    </span>
                  ) : (
                    <span className="text-slate-400">Resend invitation</span>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Right Action Area */}
          <div className="flex items-center gap-2">
            {record?.status === 'REJECTED' ? (
              hasPermission('hr:delete') && (
                <button
                  type="button"
                  onClick={() => setIsDeletingApplication(true)}
                  className="px-4 py-2 rounded-xl border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-lg shadow-rose-500/10"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Application
                </button>
              )
            ) : !isHired ? (
              <>
                <button
                  type="button"
                  onClick={() => setIsRejectingOverall(true)}
                  className="px-4 py-2 rounded-xl border border-rose-500/40 hover:bg-rose-500/10 text-rose-400 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <Ban className="w-3.5 h-3.5" /> Reject Application
                </button>

                {!isVerified ? (
                  <button
                    type="button"
                    disabled={!allDocsApproved || !record?.emailVerified || !record?.phoneVerified || verifyOverallMutation.isPending}
                    onClick={handleVerifyOverall}
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-emerald-600/20 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Mark as Fully Verified
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsHiring(true)}
                    className="px-6 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-slate-950 text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-amber-500/20 transition-all"
                  >
                    <UserCheck className="w-4 h-4" /> Hire as Active Employee
                  </button>
                )}
              </>
            ) : null}
          </div>
        </div>

        {/* Document Rejection Reason Submodal */}
        {rejectingDocId && (
          <div className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-700 rounded-xl p-5 max-w-md w-full space-y-4 shadow-2xl">
              <h3 className="font-bold text-white text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-500" />
                Reject Document — Provide Reason
              </h3>
              <p className="text-xs text-slate-400">
                Specify why this document is rejected. The candidate will see this reason and be requested to re-upload.
              </p>
              <textarea
                required
                rows={3}
                placeholder="e.g. Blurry photo, cut edges, expiry date unreadable..."
                value={docRejectReason}
                onChange={e => setDocRejectReason(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-3 text-xs text-white focus:outline-none focus:border-rose-500"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRejectingDocId(null)
                    setDocRejectReason('')
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={docRejectReason.trim().length < 3}
                  onClick={handleRejectDoc}
                  className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs disabled:opacity-50"
                >
                  Confirm Rejection
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Overall Reject Reason Submodal */}
        {isRejectingOverall && (
          <div className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-700 rounded-xl p-5 max-w-md w-full space-y-4 shadow-2xl">
              <h3 className="font-bold text-white text-sm flex items-center gap-2 text-rose-400">
                <Ban className="w-4 h-4" /> Reject Entire Onboarding
              </h3>
              <textarea
                required
                rows={3}
                placeholder="Reason for rejecting candidate onboarding..."
                value={overallRejectReason}
                onChange={e => setOverallRejectReason(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-3 text-xs text-white focus:outline-none focus:border-rose-500"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsRejectingOverall(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={overallRejectReason.trim().length < 3}
                  onClick={handleRejectOverall}
                  className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs disabled:opacity-50"
                >
                  Confirm Rejection
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Hiring Confirmation Submodal */}
        {isHiring && (
          <div className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-700 rounded-xl p-5 max-w-md w-full space-y-4 shadow-2xl">
              <h3 className="font-bold text-white text-sm flex items-center gap-2 text-amber-400">
                <UserCheck className="w-4 h-4" /> Final Hiring Confirmation
              </h3>
              <p className="text-xs text-slate-300">
                This will officially create an active <span className="font-bold text-white">{record?.name}</span> employee
                record under <span className="text-amber-400">{record?.department?.name}</span> ({record?.designation?.name})
                with active status.
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Date of Joining *</label>
                <input
                  type="date"
                  required
                  value={joiningDate}
                  onChange={e => setJoiningDate(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsHiring(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={hireMutation.isPending}
                  onClick={handleHireEmployee}
                  className="px-5 py-2 rounded-lg bg-gradient-to-r from-amber-500 to-amber-400 text-slate-950 font-bold text-xs shadow-lg shadow-amber-500/20"
                >
                  {hireMutation.isPending ? 'Hiring...' : 'Confirm Hire & Create Employee'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Delete Rejected Application Confirmation Submodal */}
        {isDeletingApplication && (
          <div className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-rose-500/30 rounded-xl p-5 max-w-md w-full space-y-4 shadow-2xl">
              <h3 className="font-bold text-white text-sm flex items-center gap-2 text-rose-400">
                <Trash2 className="w-4 h-4" /> Delete Rejected Application
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Are you sure you want to permanently delete the onboarding application for{' '}
                <span className="font-bold text-white">{record?.name}</span> ({record?.email})?
              </p>
              <div className="text-xs text-rose-300 bg-rose-500/10 p-3 rounded-lg border border-rose-500/20 leading-relaxed">
                ⚠️ <strong>Permanent Action:</strong> This will delete all candidate profile data, uploaded verification documents, OTP verification history, and audit logs. This cannot be undone.
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={deleteMutation.isPending}
                  onClick={() => setIsDeletingApplication(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs text-slate-300 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleteMutation.isPending}
                  onClick={handleDeleteApplication}
                  className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-lg shadow-rose-600/20 disabled:opacity-50"
                >
                  {deleteMutation.isPending ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Deleting…
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" /> Confirm Delete
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Record Google Form Submodal */}
        {isRecordingGoogleFormModal && (
          <div className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-700 rounded-xl p-5 max-w-md w-full space-y-4 shadow-2xl">
              <h3 className="font-bold text-white text-sm flex items-center gap-2 text-amber-400">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Record Google Form Submission
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Record that <span className="font-bold text-white">{record?.name}</span> has completed the external Google Form survey.
                You may optionally record the Google Form Response ID for reference.
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Google Form Response ID (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. 2_ABaOnuc-1234abcd"
                  value={hrGoogleFormResponseId}
                  onChange={e => setHrGoogleFormResponseId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-amber-500 font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={recordingGoogleFormLoading}
                  onClick={() => {
                    setIsRecordingGoogleFormModal(false)
                    setHrGoogleFormResponseId('')
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={recordingGoogleFormLoading}
                  onClick={handleHrRecordGoogleForm}
                  className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg shadow-emerald-600/20 flex items-center gap-1.5 disabled:opacity-50"
                >
                  {recordingGoogleFormLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Recording…
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" /> Confirm Submission
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
