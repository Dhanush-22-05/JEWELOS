import { useEffect, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { campaignApi } from '@/api/campaignApi'

function imageUrl(url: string | null) {
  if (!url) return null
  if (url.startsWith('https://')) return url
  const rawBase = import.meta.env.VITE_API_BASE_URL || '/api/v1'
  const apiUrl = rawBase.startsWith('http') ? new URL(rawBase) : new URL(rawBase, window.location.origin)
  return `${apiUrl.origin}${url.startsWith('/') ? '' : '/'}${url}`
}

export function CustomerOfferPortal() {
  const { token = '' } = useParams()
  const [search] = useSearchParams()
  const recipientId = search.get('recipientId') ?? ''
  const signature = search.get('signature') ?? ''
  const trackedRecipient = useRef('')
  const [unsubscribed, setUnsubscribed] = useState(false)
  const offerQuery = useQuery({
    queryKey: ['public-offer', token],
    queryFn: () => campaignApi.publicOffer(token),
    enabled: Boolean(token),
    retry: false,
  })
  const unsubscribeMutation = useMutation({
    mutationFn: () => campaignApi.unsubscribe(recipientId, signature),
    onSuccess: result => {
      setUnsubscribed(true)
      toast.success(`You are unsubscribed from promotional ${result.channel.toLowerCase()} messages.`)
    },
    onError: (error: Error) => toast.error(error.message),
  })

  useEffect(() => {
    if (!offerQuery.data || !recipientId || !signature || trackedRecipient.current === recipientId) return
    trackedRecipient.current = recipientId
    void campaignApi.trackClick(token, recipientId, signature).catch(error => {
      trackedRecipient.current = ''
      console.error('Campaign click tracking failed:', error instanceof Error ? error.message : 'Unknown error')
    })
  }, [offerQuery.data, recipientId, signature, token])

  const offer = offerQuery.data
  return (
    <main style={{ minHeight: '100vh', background: 'var(--color-background)', padding: '32px 16px', color: 'var(--color-foreground)' }}>
      <article style={{ maxWidth: 720, margin: '0 auto', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 12, overflow: 'hidden' }}>
        {offerQuery.isLoading && <p role="status" style={{ padding: 28 }}>Loading offer…</p>}
        {offerQuery.isError && <div role="alert" style={{ padding: 28 }}><h1>Offer unavailable</h1><p>This offer may have expired or is no longer active.</p></div>}
        {offer && <>
          {offer.imageUrl && (
            <div style={{ display: 'grid', gridTemplateColumns: offer.imageUrl.includes(',') ? 'repeat(auto-fit, minmax(280px, 1fr))' : '1fr', gap: 8 }}>
              {offer.imageUrl.split(',').map(s => s.trim()).filter(Boolean).map((src, idx) => (
                <img
                  key={src + idx}
                  src={imageUrl(src) ?? ''}
                  alt={`${offer.title} promotional poster ${idx + 1}`}
                  style={{ width: '100%', maxHeight: 420, objectFit: 'cover', borderRadius: 4 }}
                />
              ))}
            </div>
          )}
          <div style={{ padding: '24px clamp(18px, 5vw, 42px)' }}>
            <p style={{ textTransform: 'uppercase', color: 'hsl(var(--primary))', letterSpacing: 1.2, fontSize: 11, fontWeight: 700 }}>JewelOS offer</p>
            <h1 style={{ fontSize: 'clamp(25px, 6vw, 36px)', margin: '8px 0 12px' }}>{offer.title}</h1>
            <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.65 }}>{offer.description}</p>
            <p style={{ fontSize: 13, color: 'var(--color-muted-foreground)' }}>
              Valid {new Date(offer.startsAt).toLocaleDateString('en-IN')} – {new Date(offer.expiresAt).toLocaleDateString('en-IN')}
            </p>
            {offer.applicableItems.length > 0 && <p><strong>Applicable to:</strong> {offer.applicableItems.join(', ')}</p>}
            {offer.minimumPurchase !== null && <p><strong>Minimum purchase:</strong> ₹{offer.minimumPurchase.toLocaleString('en-IN')}</p>}
            {offer.terms && <section style={{ borderTop: '1px solid var(--color-border)', marginTop: 20, paddingTop: 12 }}><h2 style={{ fontSize: 14 }}>Terms and conditions</h2><p style={{ whiteSpace: 'pre-wrap', fontSize: 13 }}>{offer.terms}</p></section>}
            <p style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 22 }}>Offers are subject to the terms above. Any discount at purchase is subject to store approval and applicable POS rules.</p>
            {recipientId && signature && <div style={{ borderTop: '1px solid var(--color-border)', marginTop: 20, paddingTop: 14 }}>
              {unsubscribed
                ? <p role="status">Promotional messages for this channel have been suppressed.</p>
                : <button className="btn btn-secondary btn-sm" disabled={unsubscribeMutation.isPending} onClick={() => {
                  if (window.confirm('Stop future promotional messages on this channel?')) unsubscribeMutation.mutate()
                }}>{unsubscribeMutation.isPending ? 'Updating…' : 'Unsubscribe from promotional messages'}</button>}
            </div>}
          </div>
        </>}
      </article>
    </main>
  )
}
