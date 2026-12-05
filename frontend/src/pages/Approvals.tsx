import { useState, useMemo } from 'react'
import {
  CheckCircle,
  XCircle,
  Clock,
  ShieldCheck,
  Search,
  RotateCcw,
  Eye,
  KeyRound,
  User,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/store/AuthContext'
import { useBranches } from '@/api/branchApi'
import {
  useApprovals,
  useApprovalCounts,
  useApprovalDetails,
  useSendApprovalOtp,
  useApproveApproval,
  useRejectApproval,
  ApprovalRequestTypes,
  type ApprovalRequestType,
  type ApprovalStatus,
  type ApprovalRequestItem,
} from '@/api/approvalApi'

// ─── Styles ───────────────────────────────────────────────────────────────────

const TH: React.CSSProperties = {
  textAlign: 'left',
  padding: '10px 14px',
  fontSize: 11,
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  color: 'var(--color-muted-foreground)',
  background: 'hsl(var(--muted))',
  borderBottom: '1px solid var(--color-border)',
  whiteSpace: 'nowrap',
}

const TD: React.CSSProperties = {
  padding: '10px 14px',
  fontSize: 12,
  color: 'var(--color-foreground)',
  borderBottom: '1px solid var(--color-border)',
  verticalAlign: 'middle',
}

const fmt = (n: number | null | undefined) => (n !== null && n !== undefined ? '₹' + Number(n).toLocaleString('en-IN') : '—')

const TYPE_LABELS: Record<string, string> = {
  DISCOUNT_EXCEPTION: 'Discount Exception',
  INVOICE_CANCELLATION: 'Invoice Cancellation / Void',
  STOCK_TRANSFER_EXCEPTION: 'Stock Transfer Exception',
  PURCHASE_ORDER_EXCEPTION: 'Purchase Order Exception',
  STOCK_ADJUSTMENT_EXCEPTION: 'Stock Adjustment Exception',
  CUSTOMER_CREDIT_LIMIT_EXCEPTION: 'Credit Limit Exception',
  PAYMENT_REFUND_EXCEPTION: 'Payment Refund Exception',
  COMPLIANCE_HALLMARKING_EXCEPTION: 'Hallmarking Compliance Exemption',
}

// ─── Sub-Components: Modals ───────────────────────────────────────────────────

interface OtpModalProps {
  request: ApprovalRequestItem
  onClose: () => void
  onApproved: () => void
}

function OtpApprovalModal({ request, onClose, onApproved }: OtpModalProps) {
  const [otp, setOtp] = useState('')
  const [comment, setComment] = useState('')
  const [sentMessage, setSentMessage] = useState<string | null>(null)
  const [debugOtp, setDebugOtp] = useState<string | null>(null)

  const sendOtpMutation = useSendApprovalOtp()
  const approveMutation = useApproveApproval()

  const handleSendOtp = async () => {
    try {
      const res = await sendOtpMutation.mutateAsync(request.id)
      setSentMessage(res.message || 'OTP sent successfully.')
      if (res.debugOtp) {
        setDebugOtp(res.debugOtp)
      }
      toast.success('Security OTP dispatched.')
    } catch (err: any) {
      toast.error(err?.message || 'Failed to dispatch OTP.')
    }
  }

  const handleVerifyAndApprove = async () => {
    if (request.otpRequired && (!otp || otp.length !== 6)) {
      toast.error('Please enter the 6-digit verification OTP.')
      return
    }

    try {
      await approveMutation.mutateAsync({
        id: request.id,
        input: {
          otp: otp ? otp.trim() : undefined,
          decisionReason: comment.trim() || 'Approved by authorized manager',
        },
      })
      toast.success(`Request ${request.requestNumber} approved successfully.`)
      onApproved()
      onClose()
    } catch (err: any) {
      toast.error(err?.message || 'Approval failed.')
    }
  }

  return (
    <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, zIndex: 120, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(3px)' }} onClick={onClose} />
      <div style={{ position: 'relative', width: 440, maxWidth: '92vw', background: 'var(--color-card)', borderRadius: 12, boxShadow: '0 20px 45px rgba(0,0,0,0.3)', border: '1px solid var(--color-border)', overflow: 'hidden' }}>
        <div style={{ padding: '24px 24px 16px', textAlign: 'center', borderBottom: '1px solid var(--color-border)' }}>
          <div style={{ width: 48, height: 48, background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)', color: 'hsl(var(--primary))', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
            <KeyRound size={24} />
          </div>
          <h2 style={{ fontSize: 17, fontWeight: 700, margin: '0 0 6px 0', color: 'var(--color-foreground)' }}>
            Sensitive Authorization
          </h2>
          <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: 0, lineHeight: 1.4 }}>
            Authorizing <strong>{request.requestNumber}</strong> ({TYPE_LABELS[request.requestType] || request.requestType})
          </p>
        </div>

        <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {request.otpRequired && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}>6-Digit OTP</label>
                <button
                  type="button"
                  onClick={handleSendOtp}
                  disabled={sendOtpMutation.isPending}
                  style={{ fontSize: 11, background: 'none', border: 'none', color: 'hsl(var(--primary))', cursor: 'pointer', fontWeight: 600, textDecoration: 'underline' }}
                >
                  {sendOtpMutation.isPending ? 'Sending...' : 'Dispatch / Resend OTP'}
                </button>
              </div>
              <input
                type="text"
                maxLength={6}
                placeholder="• • • • • •"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                style={{ width: '100%', padding: '10px', fontSize: 20, letterSpacing: '0.3em', textAlign: 'center', border: '1px solid var(--color-border)', borderRadius: 8, outline: 'none', background: 'var(--color-card)', color: 'var(--color-foreground)' }}
                autoFocus
              />
              {sentMessage && <div style={{ fontSize: 11, color: 'hsl(142,60%,42%)', marginTop: 4, textAlign: 'center' }}>{sentMessage}</div>}
              {debugOtp && (
                <div style={{ fontSize: 11, color: 'hsl(var(--primary))', marginTop: 4, textAlign: 'center', background: 'color-mix(in srgb, hsl(var(--primary)) 10%, transparent)', padding: '3px 8px', borderRadius: 4 }}>
                  Test OTP: <strong>{debugOtp}</strong>
                </div>
              )}
            </div>
          )}

          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', display: 'block', marginBottom: 6 }}>
              Decision Comments / Approval Note
            </label>
            <textarea
              rows={2}
              placeholder="e.g. Authorized per manager review."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              style={{ width: '100%', padding: '8px 10px', fontSize: 12, border: '1px solid var(--color-border)', borderRadius: 6, background: 'var(--color-card)', color: 'var(--color-foreground)', outline: 'none', resize: 'vertical' }}
            />
          </div>
        </div>

        <div style={{ padding: '14px 24px', background: 'hsl(var(--muted))', borderTop: '1px solid var(--color-border)', display: 'flex', gap: 10 }}>
          <button onClick={onClose} className="btn btn-secondary" style={{ flex: 1, padding: '8px 14px', fontSize: 12 }}>
            Cancel
          </button>
          <button
            onClick={handleVerifyAndApprove}
            className="btn btn-primary"
            style={{ flex: 1, padding: '8px 14px', fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            disabled={approveMutation.isPending || (request.otpRequired && otp.length !== 6)}
          >
            <CheckCircle size={14} />
            {approveMutation.isPending ? 'Verifying...' : 'Approve & Execute'}
          </button>
        </div>
      </div>
    </div>
  )
}

interface RejectModalProps {
  request: ApprovalRequestItem
  onClose: () => void
  onRejected: () => void
}

function RejectModal({ request, onClose, onRejected }: RejectModalProps) {
  const [reason, setReason] = useState('')
  const rejectMutation = useRejectApproval()

  const handleSubmit = async () => {
    if (!reason.trim() || reason.trim().length < 5) {
      toast.error('Please provide a clear rejection reason (minimum 5 characters).')
      return
    }

    try {
      await rejectMutation.mutateAsync({
        id: request.id,
        input: { decisionReason: reason.trim() },
      })
      toast.success(`Request ${request.requestNumber} rejected.`)
      onRejected()
      onClose()
    } catch (err: any) {
      toast.error(err?.message || 'Rejection failed.')
    }
  }

  return (
    <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, zIndex: 120, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(3px)' }} onClick={onClose} />
      <div style={{ position: 'relative', width: 420, maxWidth: '92vw', background: 'var(--color-card)', borderRadius: 12, boxShadow: '0 20px 45px rgba(0,0,0,0.3)', border: '1px solid var(--color-border)', overflow: 'hidden' }}>
        <div style={{ padding: '20px 24px 14px', borderBottom: '1px solid var(--color-border)', display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)', color: 'hsl(var(--destructive))', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <XCircle size={20} />
          </div>
          <div>
            <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>Reject Approval Request</h3>
            <p style={{ fontSize: 11, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>{request.requestNumber}</p>
          </div>
        </div>

        <div style={{ padding: '18px 24px' }}>
          <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', display: 'block', marginBottom: 6 }}>
            Rejection Reason <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
          </label>
          <textarea
            rows={3}
            placeholder="State the clear compliance / business reason for rejection..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            style={{ width: '100%', padding: '8px 10px', fontSize: 12, border: '1px solid var(--color-border)', borderRadius: 6, background: 'var(--color-card)', color: 'var(--color-foreground)', outline: 'none' }}
            autoFocus
          />
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
            Transaction execution will be blocked and the requester will be notified.
          </div>
        </div>

        <div style={{ padding: '12px 24px', background: 'hsl(var(--muted))', borderTop: '1px solid var(--color-border)', display: 'flex', gap: 10 }}>
          <button onClick={onClose} className="btn btn-secondary" style={{ flex: 1, padding: '7px 12px', fontSize: 12 }}>
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            style={{ flex: 1, padding: '7px 12px', fontSize: 12, background: 'hsl(var(--destructive))', color: 'hsl(var(--destructive-foreground))', border: 'none', borderRadius: 6, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            disabled={rejectMutation.isPending || reason.trim().length < 5}
          >
            <XCircle size={14} />
            {rejectMutation.isPending ? 'Rejecting...' : 'Confirm Rejection'}
          </button>
        </div>
      </div>
    </div>
  )
}

interface DetailsModalProps {
  requestId: string
  onClose: () => void
}

function DetailsModal({ requestId, onClose }: DetailsModalProps) {
  const { data: request, isLoading } = useApprovalDetails(requestId)

  if (isLoading || !request) {
    return (
      <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, zIndex: 120, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)' }} onClick={onClose} />
        <div style={{ position: 'relative', width: 500, padding: 30, background: 'var(--color-card)', borderRadius: 10, textAlign: 'center' }}>
          Loading details...
        </div>
      </div>
    )
  }

  const p = request.payload || {}

  return (
    <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, zIndex: 120, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(3px)' }} onClick={onClose} />
      <div style={{ position: 'relative', width: 620, maxWidth: '94vw', maxHeight: '90vh', background: 'var(--color-card)', borderRadius: 12, boxShadow: '0 25px 50px rgba(0,0,0,0.3)', border: '1px solid var(--color-border)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Header */}
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--color-foreground)' }}>{request.requestNumber}</span>
              <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 12, fontWeight: 600, background: request.status === 'APPROVED' ? 'hsla(142,60%,45%,0.15)' : request.status === 'REJECTED' ? 'hsla(0,75%,50%,0.15)' : 'hsla(38,92%,50%,0.15)', color: request.status === 'APPROVED' ? 'hsl(142,70%,45%)' : request.status === 'REJECTED' ? 'hsl(0,85%,60%)' : 'hsl(38,92%,50%)' }}>
                {request.status}
              </span>
              {request.isSensitive && (
                <span style={{ fontSize: 10, padding: '2px 6px', borderRadius: 4, background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)', color: 'hsl(var(--primary))', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 3 }}>
                  <ShieldCheck size={10} /> Sensitive OTP
                </span>
              )}
            </div>
            <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
              {TYPE_LABELS[request.requestType] || request.requestType} · Created {new Date(request.createdAt).toLocaleString('en-IN')}
            </div>
          </div>
          <button onClick={onClose} aria-label="Dismiss details" style={{ background: 'none', border: 'none', fontSize: 18, color: 'var(--color-muted-foreground)', cursor: 'pointer' }}>×</button>
        </div>

        {/* Content */}
        <div style={{ padding: 20, overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Metadata Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, background: 'hsl(var(--muted))', padding: 12, borderRadius: 8, fontSize: 12 }}>
            <div>
              <span style={{ color: 'var(--color-muted-foreground)' }}>Requester: </span>
              <strong>{request.requester?.name || 'User'}</strong> ({request.requester?.email || 'N/A'})
            </div>
            <div>
              <span style={{ color: 'var(--color-muted-foreground)' }}>Branch: </span>
              <strong>{request.branch?.name || 'Main / General'}</strong>
            </div>
            <div>
              <span style={{ color: 'var(--color-muted-foreground)' }}>Amount / Value: </span>
              <strong>{fmt(request.amount)}</strong>
            </div>
            <div>
              <span style={{ color: 'var(--color-muted-foreground)' }}>Execution Status: </span>
              <strong style={{ color: request.executionStatus === 'EXECUTED' ? 'hsl(142,60%,42%)' : request.executionStatus === 'FAILED' ? 'hsl(var(--destructive))' : 'inherit' }}>
                {request.executionStatus}
              </strong>
            </div>
          </div>

          {/* Reason */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
              Justification & Business Reason
            </div>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)' }}>{request.title}</div>
            <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>{request.reason}</div>
          </div>

          {/* Type-Specific Payload Details */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: 'var(--color-muted-foreground)', marginBottom: 6 }}>
              Structured Verification Parameters
            </div>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 12, fontSize: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {request.requestType === ApprovalRequestTypes.DISCOUNT_EXCEPTION && (
                <>
                  <div>Requested Discount: <strong>{p.requestedDiscountPct}%</strong> (Permitted Limit: {p.permittedDiscountPct}%)</div>
                  <div>Original Amount: {fmt(p.originalAmount)} | Discount Amount: {fmt(p.discountAmount)}</div>
                  <div>Final Selling Price: <strong>{fmt(p.finalSellingPrice)}</strong></div>
                  {p.invoiceNumber && <div>Invoice #: <strong>{p.invoiceNumber}</strong></div>}
                </>
              )}
              {request.requestType === ApprovalRequestTypes.INVOICE_CANCELLATION && (
                <>
                  <div>Invoice Number: <strong>{p.invoiceNumber}</strong></div>
                  <div>Customer: <strong>{p.customerName}</strong></div>
                  <div>Invoice Total: {fmt(p.invoiceAmount)} | Balance: {fmt(p.balanceAmount)}</div>
                  <div>Status in Books: <strong>{p.accountingStatus}</strong></div>
                </>
              )}
              {request.requestType === ApprovalRequestTypes.STOCK_TRANSFER_EXCEPTION && (
                <>
                  <div>Source: <strong>{p.sourceBranchName}</strong> → Destination: <strong>{p.targetBranchName}</strong></div>
                  <div>Total Gross Weight: <strong>{p.totalGrossWeight ? `${p.totalGrossWeight} g` : 'N/A'}</strong></div>
                  <div>Items: {p.items?.length || 0} line item(s)</div>
                </>
              )}
              {request.requestType === ApprovalRequestTypes.PURCHASE_ORDER_EXCEPTION && (
                <>
                  <div>PO Number: <strong>{p.poNumber}</strong></div>
                  <div>Supplier: <strong>{p.supplierName}</strong></div>
                  <div>PO Amount: <strong>{fmt(p.amount)}</strong></div>
                </>
              )}
              {request.requestType === ApprovalRequestTypes.STOCK_ADJUSTMENT_EXCEPTION && (
                <>
                  <div>Item: <strong>{p.productName}</strong> (SKU: {p.sku})</div>
                  <div>Adjustment Type: <strong>{p.adjustmentType}</strong></div>
                  <div>Current Qty: {p.currentQuantity} | Adjustment: <strong>{p.requestedAdjustment > 0 ? `+${p.requestedAdjustment}` : p.requestedAdjustment}</strong></div>
                </>
              )}
              {request.requestType === ApprovalRequestTypes.CUSTOMER_CREDIT_LIMIT_EXCEPTION && (
                <>
                  <div>Customer: <strong>{p.customerName}</strong></div>
                  <div>Current Limit: {fmt(p.currentCreditLimit)} → Requested Limit: <strong>{fmt(p.requestedCreditLimit)}</strong></div>
                  <div>Outstanding Balance: {fmt(p.outstandingBalance)}</div>
                </>
              )}
              {request.requestType === ApprovalRequestTypes.PAYMENT_REFUND_EXCEPTION && (
                <>
                  <div>Customer: <strong>{p.customerName}</strong></div>
                  <div>Refund Amount: <strong>{fmt(p.refundAmount)}</strong> (Original: {fmt(p.originalPaymentAmount)})</div>
                  <div>Payment Method: <strong>{p.paymentMethod}</strong></div>
                </>
              )}
              {request.requestType === ApprovalRequestTypes.COMPLIANCE_HALLMARKING_EXCEPTION && (
                <>
                  <div>Exemption Category: <strong>{p.exemptionCategory}</strong></div>
                  <div>Legal Reference: <strong>{p.legalReference}</strong></div>
                  <div>Documented Reason: {p.documentedReason}</div>
                  <div>Article: {p.productName || p.tagNumber || 'N/A'} ({p.grossWeight}g)</div>
                </>
              )}
            </div>
          </div>

          {/* Execution Result or Error */}
          {request.executionResult && (
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: 'hsl(142,60%,42%)', marginBottom: 4 }}>
                Execution Result (Underlying Module)
              </div>
              <pre style={{ margin: 0, padding: 8, background: 'hsl(var(--muted))', borderRadius: 6, fontSize: 11, overflowX: 'auto' }}>
                {JSON.stringify(request.executionResult, null, 2)}
              </pre>
            </div>
          )}
          {request.executionError && (
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: 'hsl(var(--destructive))', marginBottom: 4 }}>
                Execution Error
              </div>
              <div style={{ padding: 8, background: 'color-mix(in srgb, hsl(var(--destructive)) 12%, transparent)', color: 'hsl(var(--destructive))', borderRadius: 6, fontSize: 11 }}>
                {request.executionError}
              </div>
            </div>
          )}

          {/* Audit Trail */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: 'var(--color-muted-foreground)', marginBottom: 8 }}>
              Immutable Audit History ({request.auditLogs?.length || 0} Events)
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {request.auditLogs?.map((log) => (
                <div key={log.id} style={{ display: 'flex', gap: 10, fontSize: 11, borderLeft: '2px solid var(--color-border)', paddingLeft: 10 }}>
                  <div style={{ minWidth: 120, color: 'var(--color-muted-foreground)' }}>
                    {new Date(log.createdAt).toLocaleString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </div>
                  <div>
                    <strong>{log.action}</strong> by {log.performedByName || 'System'}
                    {log.decisionReason && <span style={{ color: 'var(--color-muted-foreground)' }}> — "{log.decisionReason}"</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div style={{ padding: '12px 20px', background: 'hsl(var(--muted))', borderTop: '1px solid var(--color-border)', display: 'flex', justifyContent: 'flex-end' }}>
          <button onClick={onClose} className="btn btn-secondary" style={{ padding: '6px 14px', fontSize: 12 }}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function Approvals() {
  const { user } = useAuth()
  const { data: branchesData } = useBranches()
  const branches = branchesData?.data || []

  // Active Tab: PENDING, APPROVED, REJECTED, MY_REQUESTS
  const [activeTab, setActiveTab] = useState<'PENDING' | 'APPROVED' | 'REJECTED' | 'MY_REQUESTS'>('PENDING')

  // Search & Filters State
  const [search, setSearch] = useState('')
  const [branchFilter, setBranchFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [sensitivityFilter, setSensitivityFilter] = useState('')

  // Modals State
  const [selectedForDetails, setSelectedForDetails] = useState<string | null>(null)
  const [selectedForApprove, setSelectedForApprove] = useState<ApprovalRequestItem | null>(null)
  const [selectedForReject, setSelectedForReject] = useState<ApprovalRequestItem | null>(null)

  // Queries
  const { data: countsData, refetch: refetchCounts } = useApprovalCounts(branchFilter || undefined)
  const counts = countsData || { pending: 0, approved: 0, rejected: 0, cancelled: 0, total: 0 }

  const queryParams = useMemo(() => {
    return {
      status: activeTab === 'MY_REQUESTS' ? undefined : (activeTab as ApprovalStatus),
      branchId: branchFilter || undefined,
      requestType: (typeFilter as ApprovalRequestType) || undefined,
      sensitive: sensitivityFilter === 'SENSITIVE' ? true : sensitivityFilter === 'STANDARD' ? false : undefined,
      search: search.trim() || undefined,
      limit: 100,
    }
  }, [activeTab, branchFilter, typeFilter, sensitivityFilter, search])

  const { data: approvalsData, isLoading, refetch: refetchApprovals } = useApprovals(queryParams)
  const items = approvalsData?.data || []

  // Filter for MY_REQUESTS client-side when that tab is active
  const filteredItems = useMemo(() => {
    if (activeTab === 'MY_REQUESTS') {
      return items.filter((r) => r.requesterId === user?.id)
    }
    return items
  }, [items, activeTab, user?.id])

  const isFiltered = Boolean(search || branchFilter || typeFilter || sensitivityFilter)

  const clearFilters = () => {
    setSearch('')
    setBranchFilter('')
    setTypeFilter('')
    setSensitivityFilter('')
  }

  const handleActionCompleted = () => {
    refetchApprovals()
    refetchCounts()
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, height: '100%' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle size={20} style={{ color: 'hsl(142,52%,40%)' }} /> Centralized Approvals Workflow
          </h1>
          <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
            Production Maker-Checker governance, sensitive OTP authorization, and audited transaction executions.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 20, borderBottom: '1px solid var(--color-border)' }}>
        {[
          { key: 'PENDING', label: 'PENDING', count: counts.pending, icon: Clock },
          { key: 'APPROVED', label: 'APPROVED', count: counts.approved, icon: CheckCircle },
          { key: 'REJECTED', label: 'REJECTED', count: counts.rejected, icon: XCircle },
          { key: 'MY_REQUESTS', label: 'MY REQUESTS', icon: User },
        ].map((tab) => {
          const Icon = tab.icon
          const isActive = activeTab === tab.key
          return (
            <div
              key={tab.key}
              role="tab"
              aria-selected={isActive}
              data-testid={`tab-${tab.key.toLowerCase()}`}
              onClick={() => setActiveTab(tab.key as any)}
              style={{
                padding: '8px 4px',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
                color: isActive ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                borderBottom: isActive ? '2px solid hsl(var(--primary))' : '2px solid transparent',
                transition: 'all 0.15s',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Icon size={14} />
              {tab.label}
              {tab.count !== undefined && (
                <span
                  style={{
                    background: tab.key === 'PENDING' ? 'hsl(var(--destructive))' : 'hsl(var(--muted))',
                    color: tab.key === 'PENDING' ? 'hsl(var(--destructive-foreground))' : 'var(--color-foreground)',
                    fontSize: 10,
                    padding: '1px 6px',
                    borderRadius: 10,
                    fontWeight: 700,
                  }}
                >
                  {tab.count}
                </span>
              )}
            </div>
          )
        })}
      </div>

      {/* Filter Toolbar */}
      <div className="admin-filter-bar">
        {/* Search Input */}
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
            placeholder="Search approvals (request #, requester, reason, amount)..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {/* Dynamic Branch Filter */}
        <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} aria-label="Filter by Branch">
          <option value="">All Branches</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>

        {/* Request Type Filter */}
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter by Type">
          <option value="">All Exception Types</option>
          <option value="DISCOUNT_EXCEPTION">Discount Exception</option>
          <option value="INVOICE_CANCELLATION">Invoice Cancellation / Void</option>
          <option value="STOCK_TRANSFER_EXCEPTION">Stock Transfer Exception</option>
          <option value="PURCHASE_ORDER_EXCEPTION">Purchase Order Exception</option>
          <option value="STOCK_ADJUSTMENT_EXCEPTION">Stock Adjustment Exception</option>
          <option value="CUSTOMER_CREDIT_LIMIT_EXCEPTION">Customer Credit Limit Exception</option>
          <option value="PAYMENT_REFUND_EXCEPTION">Payment Refund Exception</option>
          <option value="COMPLIANCE_HALLMARKING_EXCEPTION">Compliance / Hallmarking Exemption</option>
        </select>

        {/* Sensitivity Filter */}
        <select value={sensitivityFilter} onChange={(e) => setSensitivityFilter(e.target.value)} aria-label="Filter by Sensitivity">
          <option value="">All Security Levels</option>
          <option value="SENSITIVE">Sensitive (OTP Required)</option>
          <option value="STANDARD">Standard</option>
        </select>

        {/* Clear Button */}
        {isFiltered && (
          <button
            onClick={clearFilters}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)',
              color: 'hsl(var(--destructive))',
              border: 'none',
              padding: '6px 10px',
              borderRadius: 6,
              fontSize: 12,
              cursor: 'pointer',
            }}
          >
            <RotateCcw size={12} /> Clear
          </button>
        )}

        <div style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>
          Showing {filteredItems.length} requests
        </div>
      </div>

      {/* Table */}
      <div style={{ background: 'var(--color-card)', borderRadius: 8, border: '1px solid var(--color-border)', overflow: 'hidden', flex: 1, display: 'flex', flexDirection: 'column' }}>
        <div style={{ overflowX: 'auto', flex: 1 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead style={{ position: 'sticky', top: 0, zIndex: 10 }}>
              <tr>
                <th style={TH}>Request # & Date</th>
                <th style={TH}>Type & Title</th>
                <th style={TH}>Requester</th>
                <th style={TH}>Branch</th>
                <th style={{ ...TH, textAlign: 'right' }}>Amount</th>
                <th style={{ ...TH, width: '25%' }}>Reason</th>
                <th style={TH}>Status</th>
                <th style={{ ...TH, textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '30px 10px', color: 'var(--color-muted-foreground)' }}>
                    Loading approvals...
                  </td>
                </tr>
              )}
              {!isLoading && filteredItems.length === 0 && (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--color-muted-foreground)' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                      <CheckCircle size={28} style={{ color: 'var(--color-muted-foreground)' }} />
                      <div style={{ fontSize: 13 }}>No requests match your current filters.</div>
                    </div>
                  </td>
                </tr>
              )}
              {!isLoading &&
                filteredItems.map((row) => {
                  const isRequester = row.requesterId === user?.id
                  return (
                    <tr
                      key={row.id}
                      style={{ transition: 'background 0.15s' }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--primary)) 4%, transparent)')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = '')}
                    >
                      <td style={{ ...TD, fontSize: 11, color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>
                        <div style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{row.requestNumber}</div>
                        <div>{new Date(row.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
                      </td>
                      <td style={{ ...TD, fontWeight: 600, color: 'var(--color-foreground)', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span>{row.title}</span>
                          {row.isSensitive && (
                            <span
                              title="Sensitive transaction requires OTP authorization"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 3,
                                fontSize: 10,
                                background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)',
                                color: 'hsl(var(--primary))',
                                padding: '1px 5px',
                                borderRadius: 3,
                                fontWeight: 700,
                              }}
                            >
                              <ShieldCheck size={11} /> OTP REQ
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 1, fontWeight: 400 }}>
                          {TYPE_LABELS[row.requestType] || row.requestType}
                        </div>
                      </td>
                      <td style={{ ...TD, whiteSpace: 'nowrap' }}>
                        <div>{row.requester?.name || 'User'}</div>
                        {isRequester && (
                          <span style={{ fontSize: 9, background: 'hsl(var(--muted))', color: 'var(--color-muted-foreground)', padding: '1px 4px', borderRadius: 3, fontWeight: 600 }}>
                            Maker (You)
                          </span>
                        )}
                      </td>
                      <td style={{ ...TD, whiteSpace: 'nowrap', color: 'var(--color-muted-foreground)' }}>
                        {row.branch?.name || 'General'}
                      </td>
                      <td style={{ ...TD, textAlign: 'right', fontWeight: row.amount ? 600 : 400, whiteSpace: 'nowrap' }}>
                        {fmt(row.amount)}
                      </td>
                      <td style={{ ...TD, color: 'var(--color-foreground)', fontSize: 12 }}>
                        {row.reason}
                      </td>
                      <td style={{ ...TD, whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              padding: '2px 6px',
                              borderRadius: 4,
                              width: 'fit-content',
                              background: row.status === 'APPROVED' ? 'hsla(142,60%,45%,0.15)' : row.status === 'REJECTED' ? 'hsla(0,75%,50%,0.15)' : 'hsla(38,92%,50%,0.15)',
                              color: row.status === 'APPROVED' ? 'hsl(142,70%,45%)' : row.status === 'REJECTED' ? 'hsl(0,85%,60%)' : 'hsl(38,92%,50%)',
                            }}
                          >
                            {row.status}
                          </span>
                          {row.executionStatus && row.executionStatus !== 'NOT_REQUIRED' && (
                            <span style={{ fontSize: 9, color: row.executionStatus === 'EXECUTED' ? 'hsl(142,60%,42%)' : row.executionStatus === 'FAILED' ? 'hsl(var(--destructive))' : 'var(--color-muted-foreground)' }}>
                              Exec: {row.executionStatus}
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ ...TD, textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', alignItems: 'center' }}>
                          <button
                            data-testid={`view-btn-${row.id}`}
                            title="View Request Details & Audit History"
                            onClick={() => setSelectedForDetails(row.id)}
                            style={{
                              padding: '4px 8px',
                              fontSize: 11,
                              border: '1px solid var(--color-border)',
                              background: 'var(--color-card)',
                              color: 'var(--color-foreground)',
                              borderRadius: 4,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            <Eye size={12} /> View
                          </button>

                          {row.status === 'PENDING' && (
                            <>
                              <button
                                data-testid={`reject-btn-${row.id}`}
                                onClick={() => setSelectedForReject(row)}
                                style={{
                                  padding: '4px 8px',
                                  fontSize: 11,
                                  border: '1px solid color-mix(in srgb, hsl(var(--destructive)) 30%, transparent)',
                                  background: 'color-mix(in srgb, hsl(var(--destructive)) 14%, transparent)',
                                  color: 'hsl(var(--destructive))',
                                  borderRadius: 4,
                                  cursor: 'pointer',
                                  fontWeight: 600,
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 4,
                                }}
                              >
                                <XCircle size={12} /> Reject
                              </button>

                              <button
                                data-testid={`approve-btn-${row.id}`}
                                onClick={() => setSelectedForApprove(row)}
                                disabled={isRequester}
                                title={isRequester ? 'Self-approval is forbidden by Maker-Checker policy' : 'Review & Approve'}
                                style={{
                                  padding: '4px 8px',
                                  fontSize: 11,
                                  border: '1px solid color-mix(in srgb, hsl(142,60%,45%) 30%, transparent)',
                                  background: isRequester ? 'hsl(var(--muted))' : 'color-mix(in srgb, hsl(142,60%,45%) 14%, transparent)',
                                  color: isRequester ? 'var(--color-muted-foreground)' : 'hsl(142,60%,42%)',
                                  borderRadius: 4,
                                  cursor: isRequester ? 'not-allowed' : 'pointer',
                                  fontWeight: 600,
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 4,
                                }}
                              >
                                <CheckCircle size={12} /> Approve
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modals */}
      {selectedForDetails && (
        <DetailsModal requestId={selectedForDetails} onClose={() => setSelectedForDetails(null)} />
      )}

      {selectedForApprove && (
        <OtpApprovalModal
          request={selectedForApprove}
          onClose={() => setSelectedForApprove(null)}
          onApproved={handleActionCompleted}
        />
      )}

      {selectedForReject && (
        <RejectModal
          request={selectedForReject}
          onClose={() => setSelectedForReject(null)}
          onRejected={handleActionCompleted}
        />
      )}
    </div>
  )
}
