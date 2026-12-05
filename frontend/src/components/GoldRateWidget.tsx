import { useState, useEffect } from 'react'
import { X, TrendingUp, TrendingDown, Clock, Save, AlertCircle, ChevronDown } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { goldRateApi, MOCK_GOLD_RATES, type GoldRate, type KaratType, type GoldRateHistory } from '@/api/goldRateApi'

// ─── Helpers ──────────────────────────────────────────────────────────────────
const fmt = (n: number) => '₹' + n.toLocaleString('en-IN')
const fmtTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit', hour12: true })

// ─── Gold Rate Management Panel (Modal) ──────────────────────────────────────
export function GoldRatePanel({ rates, onClose }: { rates: GoldRate[]; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [editRates, setEditRates] = useState<Record<string, string>>(() =>
    Object.fromEntries(rates.map(r => [r.karat, String(r.ratePerGram)]))
  )
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [activeTab, setActiveTab] = useState<'set' | 'history'>('set')

  // Keep editRates synced if parent rates update
  useEffect(() => {
    if (rates.length > 0) {
      setEditRates(Object.fromEntries(rates.map(r => [r.karat, String(r.ratePerGram)])))
    }
  }, [rates])

  const KARAT_ORDER: KaratType[] = ['24K', '22K', '20K', '18K', '14K', 'SILVER', 'PLATINUM']

  const [historyKarat, setHistoryKarat] = useState<KaratType>('22K')

  const { data: historyList = [] } = useQuery<GoldRateHistory[]>({
    queryKey: ['gold-rates-history', historyKarat],
    queryFn: () => goldRateApi.getRateHistory(historyKarat),
    enabled: activeTab === 'history',
  })

  const handleSave = async () => {
    setSaving(true)
    setErrorMsg(null)
    try {
      await goldRateApi.setRates({
        rates: Object.entries(editRates).map(([karat, val]) => ({
          karat: karat as KaratType,
          ratePerGram: parseFloat(val) || 0,
          note: note.trim() || undefined,
        })),
      })
      await queryClient.invalidateQueries({ queryKey: ['gold-rates'] })
      await queryClient.invalidateQueries({ queryKey: ['gold-rates-history'] })
      await queryClient.invalidateQueries({ queryKey: ['metal-rates'] })
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update gold rates. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const setRate = (karat: string, val: string) => {
    if (/^\d*\.?\d*$/.test(val)) setEditRates(prev => ({ ...prev, [karat]: val }))
  }

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 200,
      display: 'flex', alignItems: 'flex-start', justifyContent: 'flex-end',
    }}>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.5)' }} onClick={onClose} />
      <div style={{
        position: 'relative', width: 480, height: '100vh', background: 'var(--color-card)',
        display: 'flex', flexDirection: 'column',
        borderLeft: '1px solid var(--color-border)',
        boxShadow: '-4px 0 24px rgba(0,0,0,0.3)',
      }}>
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '14px 18px', borderBottom: '1px solid var(--color-border)',
          flexShrink: 0,
        }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)' }}>Gold Rate Management</div>
            <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 1 }}>
              Set today's rates — applies to all active billing
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close panel"
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', display: 'flex', padding: 4, borderRadius: 3 }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', borderBottom: '1px solid var(--color-border)', flexShrink: 0 }}>
          {(['set', 'history'] as const).map(t => (
            <button key={t} onClick={() => setActiveTab(t)}
              style={{
                flex: 1, padding: '9px 0', fontSize: 12.5, fontWeight: 600,
                background: 'none', border: 'none', cursor: 'pointer',
                color: activeTab === t ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                borderBottom: activeTab === t ? '2px solid hsl(var(--primary))' : '2px solid transparent',
                textTransform: 'capitalize',
              }}>
              {t === 'set' ? 'Set Rates' : 'Rate History'}
            </button>
          ))}
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflow: 'auto', padding: 18 }}>

          {activeTab === 'set' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

              {/* Last updated notice */}
              <div style={{
                display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px',
                background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)', border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)', borderRadius: 4,
                fontSize: 12, color: 'hsl(var(--primary))',
              }}>
                <Clock size={13} />
                <span>
                  Last updated by <strong>{rates[0]?.updatedBy ?? 'System'}</strong> at <strong>{fmtTime(rates[0]?.updatedAt ?? new Date().toISOString())}</strong>
                </span>
              </div>

              {/* Rate inputs */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {KARAT_ORDER.map(k => {
                  const currentRate = rates.find(r => r.karat === k)?.ratePerGram ?? 0
                  const isSilver = k === 'SILVER'
                  const isPlatinum = k === 'PLATINUM'
                  const label = isSilver ? 'Silver (Fine 999)' : isPlatinum ? 'Platinum (Pt 950)' : `${k} Gold`
                  return (
                    <div key={k} style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      padding: '10px 14px', background: 'var(--color-card)',
                      border: '1px solid var(--color-border)', borderRadius: 6,
                    }}>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)' }}>
                          {label}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 1 }}>
                          Current: {fmt(currentRate)}/g
                          {isSilver && currentRate > 0 && ` (₹${(currentRate * 1000).toLocaleString('en-IN')}/kg)`}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: 13, color: 'var(--color-muted-foreground)' }}>₹</span>
                        <input
                          type="text"
                          value={editRates[k] ?? ''}
                          onChange={e => setRate(k, e.target.value)}
                          placeholder="0"
                          style={{
                            width: 100, height: 32, textAlign: 'right',
                            fontSize: 13, fontWeight: 700,
                            padding: '0 8px', borderRadius: 4,
                            border: '1px solid var(--color-border)',
                            background: 'var(--color-input, #ffffff)',
                            color: 'inherit',
                          }}
                        />
                        <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>/g</span>
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Optional note */}
              <div>
                <label style={{ fontSize: 12, color: 'var(--color-muted-foreground)', display: 'block', marginBottom: 4 }}>
                  Rate update note / justification (optional)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={e => setNote(e.target.value)}
                  placeholder="e.g. Morning bullion market adjustment"
                  style={{
                    width: '100%', boxSizing: 'border-box', height: 32, fontSize: 12.5,
                    padding: '0 10px', borderRadius: 4,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-input, #ffffff)',
                    color: 'inherit',
                  }}
                />
              </div>

              {/* Warning note */}
              <div style={{
                display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px',
                background: 'color-mix(in srgb, hsl(var(--primary)) 8%, transparent)',
                borderRadius: 4, fontSize: 11.5, color: 'var(--color-muted-foreground)',
              }}>
                <AlertCircle size={13} />
                Rates will apply to <strong>all branches</strong> immediately upon saving.
              </div>

              {/* Error notice */}
              {errorMsg && (
                <div style={{
                  padding: '8px 12px',
                  background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 4,
                  fontSize: 12.5, color: '#b91c1c',
                }}>
                  {errorMsg}
                </div>
              )}

              {/* Save notice */}
              {saved && (
                <div style={{
                  display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px',
                  background: 'hsla(142,60%,45%,0.18)', border: '1px solid hsla(142,60%,45%,0.35)', borderRadius: 4,
                  fontSize: 12.5, fontWeight: 600, color: 'hsl(142,70%,65%)',
                }}>
                  ✓ Gold rates updated successfully
                </div>
              )}
            </div>
          )}

          {activeTab === 'history' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 8 }}>
                {KARAT_ORDER.map(k => (
                  <button
                    key={k}
                    onClick={() => setHistoryKarat(k)}
                    style={{
                      padding: '3px 8px', borderRadius: 4, fontSize: 11, fontWeight: 600,
                      border: historyKarat === k ? '1px solid hsl(var(--primary))' : '1px solid var(--color-border)',
                      background: historyKarat === k ? 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)' : 'var(--color-card)',
                      color: historyKarat === k ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                      cursor: 'pointer',
                    }}
                  >
                    {k === 'SILVER' ? 'Silver' : k === 'PLATINUM' ? 'Platinum' : k}
                  </button>
                ))}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
                Recent {historyKarat === 'SILVER' ? 'Silver' : historyKarat === 'PLATINUM' ? 'Platinum' : `${historyKarat} Gold`} rate audit history
              </div>
              {historyList.length === 0 ? (
                <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 12 }}>
                  No historical rate changes recorded for {historyKarat}.
                </div>
              ) : historyList.map((h, i) => {
                const prev = historyList[i + 1]
                const diff = prev ? h.ratePerGram - prev.ratePerGram : 0
                return (
                  <div key={h.id || i} style={{
                    display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px',
                    background: i === 0 ? 'hsla(38,90%,50%,0.1)' : 'var(--color-card)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 4, marginBottom: 1,
                  }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)' }}>{fmt(h.ratePerGram)}/g</span>
                        {diff !== 0 && (
                          <span style={{ display: 'flex', alignItems: 'center', gap: 2, fontSize: 11, fontWeight: 600, color: diff > 0 ? 'hsl(142,70%,65%)' : 'hsl(0,80%,65%)' }}>
                            {diff > 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                            {diff > 0 ? '+' : ''}{diff}
                          </span>
                        )}
                        {i === 0 && <span style={{ fontSize: 10, fontWeight: 700, background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)', color: 'hsl(var(--primary))', border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)', borderRadius: 3, padding: '1px 5px' }}>Current</span>}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                        {h.setBy} · {h.source} · {h.note && <em>{h.note}</em>}
                      </div>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {fmtDate(h.setAt)}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        {activeTab === 'set' && (
          <div style={{
            padding: '12px 18px', borderTop: '1px solid var(--color-border)',
            display: 'flex', gap: 8, flexShrink: 0, background: 'var(--color-card)',
          }}>
            <button onClick={onClose}
              style={{ flex: 1, height: 34, borderRadius: 4, border: '1px solid var(--color-border)', background: 'var(--color-card)', fontSize: 12.5, fontWeight: 500, cursor: 'pointer', color: 'var(--color-foreground)' }}>
              Cancel
            </button>
            <button onClick={handleSave} disabled={saving}
              style={{
                flex: 2, height: 34, borderRadius: 4, border: 'none',
                background: saving ? 'color-mix(in srgb, hsl(var(--primary)) 70%, transparent)' : 'hsl(var(--primary))',
                color: 'hsl(var(--primary-foreground))', fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              }}>
              {saving ? 'Saving…' : <><Save size={13} /> Update Gold Rates</>}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Topbar Widget ────────────────────────────────────────────────────────────
export function GoldRateWidget() {
  const [open, setOpen] = useState(false)
  const { data: rates = MOCK_GOLD_RATES } = useQuery<GoldRate[]>({
    queryKey: ['gold-rates'],
    queryFn: goldRateApi.getCurrentRates,
    staleTime: 60000,
  })

  const rate22 = rates.find(r => r.karat === '22K') || MOCK_GOLD_RATES.find(r => r.karat === '22K')
  const rate18 = rates.find(r => r.karat === '18K') || MOCK_GOLD_RATES.find(r => r.karat === '18K')

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        title="Click to manage gold rates"
        style={{
          display: 'flex', alignItems: 'center', gap: 8,
          border: '1px solid color-mix(in srgb, hsl(var(--primary)) 35%, transparent)', borderRadius: 4,
          padding: '4px 10px', background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)',
          fontSize: 11.5, cursor: 'pointer', whiteSpace: 'nowrap',
          transition: 'all 0.15s',
          fontFamily: 'inherit',
        }}
        onMouseEnter={e => (e.currentTarget.style.borderColor = 'hsl(var(--primary))')}
        onMouseLeave={e => (e.currentTarget.style.borderColor = 'color-mix(in srgb, hsl(var(--primary)) 35%, transparent)')}
      >
        {/* 22K */}
        <span>
          <span style={{ color: 'var(--color-muted-foreground)', fontWeight: 500 }}>22K </span>
          <span style={{ color: 'hsl(var(--primary))', fontWeight: 700 }}>
            ₹{(rate22?.ratePerGram ?? 7250).toLocaleString('en-IN')}/g
          </span>
        </span>

        <span style={{ color: 'var(--color-border)' }}>·</span>

        {/* 18K */}
        <span>
          <span style={{ color: 'var(--color-muted-foreground)', fontWeight: 500 }}>18K </span>
          <span style={{ color: 'hsl(var(--primary))', fontWeight: 700 }}>
            ₹{(rate18?.ratePerGram ?? 5900).toLocaleString('en-IN')}/g
          </span>
        </span>

        <ChevronDown size={11} style={{ color: "hsl(var(--primary))", marginLeft: 2 }} />
      </button>

      {open && <GoldRatePanel rates={rates} onClose={() => setOpen(false)} />}
    </>
  )
}
