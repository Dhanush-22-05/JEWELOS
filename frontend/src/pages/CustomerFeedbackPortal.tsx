import { useState, useMemo } from 'react'
import { useParams, Link } from 'react-router-dom'
import {
  Star,
  CheckCircle2,
  Building2,
  ShoppingBag,
  Sparkles,
  ShieldCheck,
  Send,
  AlertCircle,
  MessageSquare,
  Lock,
} from 'lucide-react'
import { toast } from 'sonner'
import { usePublicFeedback, useSubmitFeedback } from '@/api/feedbackApi'
import { LoadingState } from '@/components/ui/states/LoadingState'

const STAR_LABELS: Record<number, { title: string; desc: string; color: string }> = {
  5: { title: 'Excellent', desc: 'Exceptional craftsmanship & service', color: '#f59e0b' },
  4: { title: 'Very Good', desc: 'Delighted with our jewellery', color: '#fbbf24' },
  3: { title: 'Good', desc: 'Satisfied with the experience', color: '#10b981' },
  2: { title: 'Needs Improvement', desc: 'We will address your concerns immediately', color: '#f97316' },
  1: { title: 'Unsatisfactory', desc: 'Escalated to showroom management', color: '#ef4444' },
}

const CATEGORIES = [
  { value: 'CUSTOMER_SERVICE', label: 'Customer Service & Staff Conduct' },
  { value: 'PRODUCT_QUALITY', label: 'Jewellery Quality, Finish & Purity' },
  { value: 'BILLING_PRICING', label: 'Billing, Rates & Transparent Pricing' },
  { value: 'SIZING_CUSTOMIZATION', label: 'Sizing, Fitting & Custom Designs' },
  { value: 'DELIVERY_DELAY', label: 'Delivery, Hallmarking & Dispatch' },
  { value: 'OTHER', label: 'General Showroom Experience' },
]

export function CustomerFeedbackPortal() {
  const { token } = useParams<{ token: string }>()
  const { data: feedbackData, isLoading, isError, refetch } = usePublicFeedback(token)
  const submitMutation = useSubmitFeedback()

  const [rating, setRating] = useState<number>(5)
  const [hoveredStar, setHoveredStar] = useState<number | null>(null)
  const [category, setCategory] = useState<string>('CUSTOMER_SERVICE')
  const [comments, setComments] = useState<string>('')
  const [submittedSuccessfully, setSubmittedSuccessfully] = useState<boolean>(false)

  const activeStar = hoveredStar || rating

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!token) {
      toast.error('Invalid feedback link.')
      return
    }
    if (rating < 1 || rating > 5) {
      toast.error('Please select a star rating from 1 to 5.')
      return
    }

    try {
      await submitMutation.mutateAsync({
        token,
        rating,
        category,
        comments: comments.trim() || undefined,
      })
      setSubmittedSuccessfully(true)
      toast.success('Thank you! Your feedback has been recorded.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to submit feedback. Please try again.')
    }
  }

  if (isLoading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0f172a', color: '#f8fafc' }}>
        <LoadingState />
      </div>
    )
  }

  if (isError || !feedbackData) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0f172a', padding: 24 }}>
        <div style={{ maxWidth: 460, width: '100%', background: '#1e293b', border: '1px solid #334155', borderRadius: 12, padding: 32, textAlign: 'center' }}>
          <AlertCircle size={48} color="#ef4444" style={{ margin: '0 auto 16px' }} />
          <h2 style={{ fontSize: 20, fontWeight: 700, color: '#f8fafc', marginBottom: 8 }}>Feedback Link Expired or Not Found</h2>
          <p style={{ fontSize: 14, color: '#94a3b8', marginBottom: 20 }}>
            This customer feedback link may be invalid or has already expired. If you made a recent jewellery purchase, please ask our showroom desk for an updated review link.
          </p>
          <button onClick={() => refetch()} className="btn btn-secondary btn-sm" style={{ background: '#334155', color: '#f8fafc', border: 'none', padding: '8px 16px', borderRadius: 6, cursor: 'pointer' }}>
            Try Again
          </button>
        </div>
      </div>
    )
  }

  // If already submitted (either just now or previously)
  if (feedbackData.isSubmitted || submittedSuccessfully) {
    const finalRating = feedbackData.rating || rating
    const finalCategory = feedbackData.category || category
    const finalComments = feedbackData.feedbackComments || comments

    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(180deg, #0f172a 0%, #1e1b4b 100%)', padding: 24, fontFamily: 'system-ui, -apple-system, sans-serif' }}>
        <div style={{ maxWidth: 520, width: '100%', background: '#1e293b', border: '1px solid #334155', borderRadius: 16, padding: '36px 32px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)', textAlign: 'center' }}>
          <div style={{ width: 64, height: 64, borderRadius: 32, background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
            <CheckCircle2 size={36} />
          </div>

          <h1 style={{ fontSize: 22, fontWeight: 800, color: '#f8fafc', margin: '0 0 6px', letterSpacing: '-0.02em' }}>
            Thank You for Your Feedback!
          </h1>
          <p style={{ fontSize: 13, color: '#94a3b8', margin: '0 0 24px' }}>
            Your genuine feedback helps {feedbackData.companyName} maintain the highest standard of gold &amp; diamond craftsmanship.
          </p>

          <div style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 10, padding: '16px 20px', textAlign: 'left', marginBottom: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase' }}>Your Rating</span>
              <div style={{ display: 'flex', gap: 3 }}>
                {[1, 2, 3, 4, 5].map(s => (
                  <Star key={s} size={16} fill={s <= finalRating ? '#f59e0b' : 'none'} color={s <= finalRating ? '#f59e0b' : '#475569'} />
                ))}
              </div>
            </div>

            {feedbackData.invoiceNumber && (
              <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 6 }}>
                <strong>Verified Purchase:</strong> {feedbackData.invoiceNumber}
              </div>
            )}

            {feedbackData.items && feedbackData.items.length > 0 && (
              <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 6 }}>
                <strong>Purchased Items:</strong> {feedbackData.items.map(it => `${it.name}${it.grossWeight ? ` (${it.grossWeight}g)` : ''}`).join(', ')}
              </div>
            )}

            <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 6 }}>
              <strong>Category:</strong> {CATEGORIES.find(c => c.value === finalCategory)?.label || finalCategory}
            </div>

            {finalComments && (
              <div style={{ fontSize: 12, color: '#cbd5e1', marginTop: 10, fontStyle: 'italic', borderLeft: '2px solid #f59e0b', paddingLeft: 10 }}>
                &ldquo;{finalComments}&rdquo;
              </div>
            )}
          </div>

          {feedbackData.staffResponse && (
            <div style={{ background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.25)', borderRadius: 10, padding: 16, textAlign: 'left', marginBottom: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: '#f59e0b', textTransform: 'uppercase', marginBottom: 6 }}>
                <Building2 size={13} /> Official Response from {feedbackData.companyName}
              </div>
              <p style={{ fontSize: 13, color: '#f8fafc', margin: 0, lineHeight: 1.5 }}>
                {feedbackData.staffResponse}
              </p>
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 11, color: '#64748b' }}>
            <ShieldCheck size={13} color="#10b981" /> Verified Customer Submission · Protected &amp; Authenticated
          </div>
        </div>
      </div>
    )
  }

  // Active form submission view
  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(180deg, #090d16 0%, #0f172a 100%)', padding: '32px 16px', fontFamily: 'system-ui, -apple-system, sans-serif', color: '#f8fafc' }}>
      <div style={{ maxWidth: 540, margin: '0 auto' }}>
        
        {/* Brand Banner */}
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '6px 14px', borderRadius: 20, background: 'rgba(245, 158, 11, 0.12)', border: '1px solid rgba(245, 158, 11, 0.25)', color: '#f59e0b', fontSize: 12, fontWeight: 600, marginBottom: 12 }}>
            <Sparkles size={14} /> Official Customer Feedback &amp; Review
          </div>
          <h1 style={{ fontSize: 26, fontWeight: 800, color: '#f8fafc', margin: '0 0 6px', letterSpacing: '-0.02em' }}>
            {feedbackData.companyName}
          </h1>
          <p style={{ fontSize: 13, color: '#94a3b8', margin: 0 }}>
            {feedbackData.branchName ? `${feedbackData.branchName} · ` : ''}How was your jewellery experience with us?
          </p>
        </div>

        {/* Form Container */}
        <div style={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 16, padding: '28px 24px', boxShadow: '0 20px 40px rgba(0,0,0,0.4)' }}>
          
          {/* Customer / Purchase Reference Card */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', background: '#0f172a', border: '1px solid #334155', borderRadius: 10, marginBottom: 24 }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#f8fafc' }}>
                Hello, {feedbackData.customerName}
              </div>
              <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
                Mobile: {feedbackData.customerMobile}
              </div>
            </div>
            {feedbackData.invoiceNumber && (
              <div style={{ textAlign: 'right' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', borderRadius: 4, fontSize: 11, fontWeight: 600, background: 'rgba(59, 130, 246, 0.15)', color: '#60a5fa', border: '1px solid rgba(59, 130, 246, 0.3)' }}>
                  <ShoppingBag size={11} /> {feedbackData.invoiceNumber}
                </span>
                {feedbackData.invoiceDate && (
                  <div style={{ fontSize: 10, color: '#64748b', marginTop: 3 }}>
                    {new Date(feedbackData.invoiceDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Purchased Jewellery Items (if invoice linked) */}
          {feedbackData.items && feedbackData.items.length > 0 && (
            <div style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 10, padding: '12px 16px', marginBottom: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: '#f59e0b', textTransform: 'uppercase', marginBottom: 8, letterSpacing: '0.04em' }}>
                <ShoppingBag size={13} /> Purchased Jewellery Items
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {feedbackData.items.map((item, idx) => (
                  <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5, color: '#f8fafc', padding: '4px 0', borderBottom: idx < feedbackData.items!.length - 1 ? '1px dashed #334155' : 'none' }}>
                    <span style={{ fontWeight: 600 }}>{item.name}</span>
                    <div style={{ display: 'flex', gap: 8, fontSize: 11, color: '#94a3b8' }}>
                      {item.purity && <span style={{ background: 'rgba(245, 158, 11, 0.15)', color: '#fbbf24', padding: '1px 6px', borderRadius: 4, fontWeight: 600 }}>{item.purity}</span>}
                      {item.grossWeight && <span>{item.grossWeight}g</span>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            
            {/* Interactive 5-Star Rating */}
            <div style={{ textAlign: 'center', padding: '16px 12px', background: '#0f172a', borderRadius: 12, border: '1px solid #334155' }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#cbd5e1', marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Rate Your Overall Experience *
              </label>

              <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginBottom: 10 }}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    onMouseEnter={() => setHoveredStar(star)}
                    onMouseLeave={() => setHoveredStar(null)}
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      padding: 4,
                      transition: 'transform 0.15s ease',
                      transform: activeStar === star ? 'scale(1.2)' : 'scale(1)',
                    }}
                    aria-label={`${star} star`}
                  >
                    <Star
                      size={36}
                      fill={star <= activeStar ? STAR_LABELS[star]?.color || '#f59e0b' : 'none'}
                      color={star <= activeStar ? STAR_LABELS[star]?.color || '#f59e0b' : '#475569'}
                      strokeWidth={1.5}
                    />
                  </button>
                ))}
              </div>

              <div style={{ fontSize: 15, fontWeight: 700, color: STAR_LABELS[activeStar]?.color || '#f59e0b' }}>
                {activeStar} {activeStar === 1 ? 'Star' : 'Stars'} — {STAR_LABELS[activeStar]?.title}
              </div>
              <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>
                {STAR_LABELS[activeStar]?.desc}
              </div>
            </div>

            {/* Category Dropdown */}
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#cbd5e1', marginBottom: 6 }}>
                What is this review regarding?
              </label>
              <select
                value={category}
                onChange={e => setCategory(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: 8,
                  background: '#0f172a',
                  border: '1px solid #334155',
                  color: '#f8fafc',
                  fontSize: 13,
                  outline: 'none',
                }}
              >
                {CATEGORIES.map(c => (
                  <option key={c.value} value={c.value} style={{ background: '#0f172a', color: '#f8fafc' }}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Comments Textarea */}
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#cbd5e1', marginBottom: 6 }}>
                Your Comments &amp; Suggestions (Optional)
              </label>
              <textarea
                value={comments}
                onChange={e => setComments(e.target.value)}
                placeholder="Share your thoughts on gold purity, diamond sparkle, staff assistance, or anything we can improve..."
                rows={4}
                maxLength={2000}
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  borderRadius: 8,
                  background: '#0f172a',
                  border: '1px solid #334155',
                  color: '#f8fafc',
                  fontSize: 13,
                  outline: 'none',
                  resize: 'vertical',
                  boxSizing: 'border-box',
                }}
              />
              <div style={{ fontSize: 11, color: '#64748b', textAlign: 'right', marginTop: 4 }}>
                {comments.length} / 2000 characters
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={submitMutation.isPending}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                width: '100%',
                padding: '14px 20px',
                borderRadius: 8,
                background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                color: '#0f172a',
                fontSize: 14,
                fontWeight: 700,
                border: 'none',
                cursor: submitMutation.isPending ? 'not-allowed' : 'pointer',
                boxShadow: '0 4px 14px rgba(245, 158, 11, 0.4)',
                transition: 'opacity 0.15s ease',
                opacity: submitMutation.isPending ? 0.7 : 1,
              }}
            >
              {submitMutation.isPending ? (
                <span>Submitting Your Review…</span>
              ) : (
                <>
                  <Send size={15} />
                  <span>Submit Genuine Feedback</span>
                </>
              )}
            </button>
          </form>

          {/* Security & Verification Footer */}
          <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid #334155', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 11, color: '#64748b' }}>
            <Lock size={12} color="#10b981" /> Secure &amp; End-to-End Verified Feedback Portal
          </div>
        </div>

      </div>
    </div>
  )
}

