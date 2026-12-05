import { useState, useEffect } from 'react'
import { X, QrCode, Copy, Share2, ExternalLink, CheckCircle2, Loader2, AlertCircle, MessageCircle, Mail, Send } from 'lucide-react'
import { toast } from 'sonner'
import { useGenerateFeedbackLink, useSendFeedbackLink, buildCustomerFeedbackUrl } from '@/api/feedbackApi'

export interface FeedbackCustomerTarget {
  id?: string
  name: string
  mobile: string
  email?: string
  invoiceNumber?: string
  invoiceId?: string
}

interface CustomerFeedbackLinkModalProps {
  customer: FeedbackCustomerTarget | null
  isOpen: boolean
  onClose: () => void
}

export function CustomerFeedbackLinkModal({ customer, isOpen, onClose }: CustomerFeedbackLinkModalProps) {
  const generateLinkMutation = useGenerateFeedbackLink()
  const sendFeedbackLinkMutation = useSendFeedbackLink()
  const [linkData, setLinkData] = useState<{
    token: string
    ticketNumber: string
    url: string
  } | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [customerEmail, setCustomerEmail] = useState(customer?.email || '')
  const [linkWhatsappStatus, setLinkWhatsappStatus] = useState<'READY' | 'SENT'>('READY')
  const [linkEmailStatus, setLinkEmailStatus] = useState<'READY' | 'SENT'>('READY')
  const [linkWhatsappCooldown, setLinkWhatsappCooldown] = useState(0)
  const [linkEmailCooldown, setLinkEmailCooldown] = useState(0)
  const [linkSendingWhatsapp, setLinkSendingWhatsapp] = useState(false)
  const [linkSendingEmail, setLinkSendingEmail] = useState(false)

  useEffect(() => {
    let timer: NodeJS.Timeout
    if (linkWhatsappCooldown > 0) {
      timer = setTimeout(() => setLinkWhatsappCooldown(prev => prev - 1), 1000)
    }
    return () => clearTimeout(timer)
  }, [linkWhatsappCooldown])

  useEffect(() => {
    let timer: NodeJS.Timeout
    if (linkEmailCooldown > 0) {
      timer = setTimeout(() => setLinkEmailCooldown(prev => prev - 1), 1000)
    }
    return () => clearTimeout(timer)
  }, [linkEmailCooldown])

  useEffect(() => {
    if (customer?.email) {
      setCustomerEmail(customer.email)
    }
  }, [customer?.email])

  useEffect(() => {
    if (!isOpen || !customer) {
      setLinkData(null)
      setErrorMsg(null)
      return
    }

    let isMounted = true

    const generate = async () => {
      try {
        setErrorMsg(null)
        const res = await generateLinkMutation.mutateAsync({
          customerName: customer.name.trim(),
          customerMobile: customer.mobile.trim(),
          customerId: customer.id || undefined,
          invoiceNumber: customer.invoiceNumber?.trim() || undefined,
          invoiceId: customer.invoiceId || undefined,
        })

        if (!isMounted) return

        const token = res.feedbackToken || res.token
        const { url: fullUrl, error: urlError } = buildCustomerFeedbackUrl(token)

        if (urlError || !fullUrl) {
          setErrorMsg(urlError || 'Could not construct customer feedback URL.')
          return
        }

        setLinkData({
          token,
          ticketNumber: res.ticketNumber,
          url: fullUrl,
        })
      } catch (err: any) {
        if (!isMounted) return
        setErrorMsg(err?.message || 'Failed to generate feedback link for customer.')
      }
    }

    void generate()

    return () => {
      isMounted = false
    }
  }, [isOpen, customer?.id, customer?.name, customer?.mobile, customer?.invoiceId])

  if (!isOpen || !customer) return null

  const handleCopy = () => {
    if (!linkData?.url) return
    navigator.clipboard.writeText(linkData.url)
    toast.success('Feedback link copied to clipboard!')
  }

  const handleSendWhatsApp = async () => {
    if (!linkData) return
    setLinkSendingWhatsapp(true)
    try {
      await sendFeedbackLinkMutation.mutateAsync({
        channel: 'WHATSAPP',
        customerName: customer.name,
        customerMobile: customer.mobile,
        ticketNumber: linkData.ticketNumber,
        url: linkData.url,
      })
      const cleanPhone = customer.mobile.replace(/\D/g, '')
      const phoneWithCountry = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone
      const msg = `Namaste ${customer.name}! Thank you for visiting JewelOS. We would love to hear your feedback on your experience. Please rate your visit: ${linkData.url}`
      window.open(`https://api.whatsapp.com/send?phone=${phoneWithCountry}&text=${encodeURIComponent(msg)}`, '_blank')
      setLinkWhatsappStatus('SENT')
      setLinkWhatsappCooldown(15)
      toast.success(`WhatsApp invitation launched for ${customer.name}`)
    } catch (err: any) {
      toast.error(err?.message || 'Failed to dispatch WhatsApp link')
    } finally {
      setLinkSendingWhatsapp(false)
    }
  }

  const handleSendEmail = async () => {
    if (!linkData) return
    const targetEmail = customerEmail.trim()
    if (!targetEmail) {
      toast.error('Please enter customer email address')
      return
    }
    setLinkSendingEmail(true)
    try {
      const res = await sendFeedbackLinkMutation.mutateAsync({
        channel: 'EMAIL',
        customerName: customer.name,
        customerMobile: customer.mobile,
        customerEmail: targetEmail,
        ticketNumber: linkData.ticketNumber,
        url: linkData.url,
      })
      if (res?.mailtoFallbackUrl) {
        window.open(res.mailtoFallbackUrl, '_blank')
      }
      setLinkEmailStatus('SENT')
      setLinkEmailCooldown(15)
      toast.success(res?.message || `Email invitation dispatched to ${targetEmail}`)
    } catch (err: any) {
      toast.error(err?.message || 'Failed to dispatch email link')
    } finally {
      setLinkSendingEmail(false)
    }
  }

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      zIndex: 250,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'rgba(0,0,0,0.55)',
      backdropFilter: 'blur(3px)',
    }}>
      <div style={{
        background: 'var(--color-card)',
        border: '1px solid var(--color-border)',
        borderRadius: 12,
        width: 460,
        maxWidth: '92vw',
        padding: 22,
        boxShadow: '0 12px 36px rgba(0,0,0,0.25)',
      }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{
              width: 32,
              height: 32,
              borderRadius: 8,
              background: 'color-mix(in srgb, #2563eb 15%, transparent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#2563eb',
            }}>
              <QrCode size={18} />
            </div>
            <div>
              <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
                Customer Feedback Link & QR
              </h3>
              <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '1px 0 0' }}>
                {customer.name} ({customer.mobile})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 4 }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Loading State */}
        {generateLinkMutation.isPending && (
          <div style={{ padding: '36px 20px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <Loader2 size={32} className="animate-spin" style={{ color: 'hsl(var(--primary))' }} />
            <div style={{ fontSize: 13, color: 'var(--color-muted-foreground)' }}>
              Generating secure customer feedback link...
            </div>
          </div>
        )}

        {/* Error State */}
        {errorMsg && !generateLinkMutation.isPending && (
          <div style={{
            padding: 14,
            borderRadius: 8,
            background: 'color-mix(in srgb, #ef4444 12%, transparent)',
            border: '1px solid color-mix(in srgb, #ef4444 30%, transparent)',
            color: '#ef4444',
            fontSize: 12.5,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            marginBottom: 14,
          }}>
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Success View */}
        {linkData && !generateLinkMutation.isPending && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Status Badge */}
            <div style={{
              padding: '10px 14px',
              borderRadius: 8,
              background: 'color-mix(in srgb, hsl(142, 70%, 42%) 12%, transparent)',
              border: '1px solid color-mix(in srgb, hsl(142, 70%, 42%) 30%, transparent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={16} style={{ color: 'hsl(142, 70%, 42%)' }} />
                <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-foreground)' }}>
                  Active Invitation: <strong>{linkData.ticketNumber}</strong>
                </span>
              </div>
              {customer.invoiceNumber && (
                <span style={{ fontSize: 11, background: 'hsl(var(--muted))', padding: '2px 6px', borderRadius: 4, color: 'var(--color-foreground)' }}>
                  {customer.invoiceNumber}
                </span>
              )}
            </div>

            {/* QR Code */}
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              padding: 16,
              background: 'var(--color-background)',
              borderRadius: 8,
              border: '1px solid var(--color-border)',
            }}>
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(linkData.url)}`}
                alt={`QR code for ${customer.name}`}
                style={{ width: 150, height: 150, borderRadius: 6, background: '#ffffff', padding: 8 }}
              />
              <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 8 }}>
                Customer scans with their mobile camera to rate their purchase
              </div>
            </div>

            {/* URL Input & Copy */}
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                type="text"
                readOnly
                value={linkData.url}
                style={{
                  flex: 1,
                  padding: '7px 10px',
                  fontSize: 11.5,
                  fontFamily: 'monospace',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: 'hsl(var(--muted))',
                  color: 'var(--color-foreground)',
                }}
              />
              <button
                type="button"
                onClick={handleCopy}
                className="btn btn-secondary btn-sm"
                title="Copy Link"
                style={{ display: 'flex', alignItems: 'center', gap: 4 }}
              >
                <Copy size={13} />
                <span>Copy</span>
              </button>
            </div>

            {/* Multi-Channel Dispatch ("like a hiring link send") */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 12, background: 'var(--color-background)', borderRadius: 8, border: '1px solid var(--color-border)' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span>Direct Customer Dispatch Channels</span>
                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 400 }}>Automated delivery with audit tracking</span>
              </div>

              {/* WhatsApp Channel */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', background: 'var(--color-card)', borderRadius: 6, border: '1px solid var(--color-border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ width: 32, height: 32, borderRadius: 6, background: '#25D36622', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#25D366' }}>
                    <MessageCircle size={18} />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--color-foreground)' }}>WhatsApp</span>
                      <span style={{
                        fontSize: 10,
                        fontWeight: 700,
                        padding: '1px 6px',
                        borderRadius: 4,
                        background: linkWhatsappStatus === 'SENT' ? 'color-mix(in srgb, hsl(142, 70%, 42%) 15%, transparent)' : 'hsl(var(--muted))',
                        color: linkWhatsappStatus === 'SENT' ? 'hsl(142, 70%, 42%)' : 'var(--color-muted-foreground)',
                      }}>
                        {linkWhatsappStatus === 'SENT' ? 'SENT' : 'READY TO SEND'}
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                      {customer.mobile}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={linkWhatsappCooldown > 0 || linkSendingWhatsapp}
                  onClick={handleSendWhatsApp}
                  className="btn btn-secondary btn-sm"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    background: linkWhatsappCooldown > 0 ? 'var(--color-muted)' : '#25D366',
                    color: linkWhatsappCooldown > 0 ? 'var(--color-muted-foreground)' : '#ffffff',
                    border: 'none',
                    fontWeight: 600,
                    fontSize: 11.5,
                  }}
                >
                  <Share2 size={13} />
                  <span>
                    {linkWhatsappCooldown > 0
                      ? `Resend in ${linkWhatsappCooldown}s`
                      : linkSendingWhatsapp
                      ? 'Sending...'
                      : 'WhatsApp Share'}
                  </span>
                </button>
              </div>

              {/* Email Channel */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', background: 'var(--color-card)', borderRadius: 6, border: '1px solid var(--color-border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, marginRight: 10 }}>
                  <div style={{ width: 32, height: 32, borderRadius: 6, background: '#3b82f622', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#3b82f6' }}>
                    <Mail size={18} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--color-foreground)' }}>Email Invitation</span>
                      <span style={{
                        fontSize: 10,
                        fontWeight: 700,
                        padding: '1px 6px',
                        borderRadius: 4,
                        background: linkEmailStatus === 'SENT' ? 'color-mix(in srgb, hsl(142, 70%, 42%) 15%, transparent)' : 'hsl(var(--muted))',
                        color: linkEmailStatus === 'SENT' ? 'hsl(142, 70%, 42%)' : 'var(--color-muted-foreground)',
                      }}>
                        {linkEmailStatus === 'SENT' ? 'SENT' : 'READY TO SEND'}
                      </span>
                    </div>
                    <input
                      type="email"
                      placeholder="Enter customer email to send"
                      value={customerEmail}
                      onChange={e => setCustomerEmail(e.target.value)}
                      style={{ width: '100%', maxWidth: 220, fontSize: 11, padding: '2px 6px', borderRadius: 4, border: '1px solid var(--color-border)', marginTop: 2, background: 'var(--color-background)', color: 'var(--color-foreground)' }}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  disabled={linkEmailCooldown > 0 || linkSendingEmail}
                  onClick={handleSendEmail}
                  className="btn btn-secondary btn-sm"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    background: linkEmailCooldown > 0 ? 'var(--color-muted)' : '#3b82f6',
                    color: linkEmailCooldown > 0 ? 'var(--color-muted-foreground)' : '#ffffff',
                    border: 'none',
                    fontWeight: 600,
                    fontSize: 11.5,
                  }}
                >
                  <Send size={13} />
                  <span>
                    {linkEmailCooldown > 0
                      ? `Resend in ${linkEmailCooldown}s`
                      : linkSendingEmail
                      ? 'Dispatching...'
                      : 'Send via Email'}
                  </span>
                </button>
              </div>
            </div>

            {/* Quick Action Preview */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 8 }}>
              <a
                href={linkData.url}
                target="_blank"
                rel="noreferrer"
                className="btn btn-secondary btn-sm"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  textDecoration: 'none',
                  fontWeight: 600,
                }}
              >
                <ExternalLink size={13} />
                <span>Open Portal</span>
              </a>
            </div>
          </div>
        )}

        {/* Footer */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
          <button type="button" onClick={onClose} className="btn btn-primary btn-sm">
            Done
          </button>
        </div>
      </div>
    </div>
  )
}

