import React, { useState, useEffect } from 'react'
import {
  X,
  CheckCircle2,
  Clock,
  ArrowRight,
  Flame,
  ShieldCheck,
  Scale,
  FileText,
  Sparkles,
  AlertTriangle,
  Layers,
  Building2,
  RefreshCw,
  User,
} from 'lucide-react'
import { metalsApi, type OldGoldTraceabilityGraph } from '@/api/metalsApi'

interface OldGoldTraceabilityModalProps {
  identifier: string
  onClose: () => void
}

export function OldGoldTraceabilityModal({ identifier, onClose }: OldGoldTraceabilityModalProps) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<OldGoldTraceabilityGraph | null>(null)

  const loadData = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await metalsApi.getTraceability(identifier)
      setData(res)
    } catch (err: any) {
      setError(err?.message || 'Failed to load traceability details.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [identifier])

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.7)',
        backdropFilter: 'blur(4px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        data-testid="old-gold-traceability-modal"
        style={{
          background: 'var(--color-card, #1e2430)',
          border: '1px solid var(--color-border, #333d4f)',
          borderRadius: 12,
          width: '100%',
          maxWidth: 900,
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 20px 50px rgba(0,0,0,0.5)',
          overflow: 'hidden',
          color: 'var(--color-foreground, #f8fafc)',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--color-border, #333d4f)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'var(--color-background, #141820)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 8,
                background: 'color-mix(in srgb, hsl(var(--primary, 43 96% 56%)) 15%, transparent)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'hsl(var(--primary, 43 96% 56%))',
              }}
            >
              <Sparkles size={18} />
            </div>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                Old Gold Processing Traceability
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    padding: '2px 8px',
                    borderRadius: 4,
                    background: 'hsl(var(--muted, 215 25% 27%))',
                    color: 'hsl(var(--primary, 43 96% 56%))',
                    letterSpacing: '0.5px',
                  }}
                >
                  {identifier}
                </span>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground, #94a3b8)', marginTop: 2 }}>
                Full provenance: Customer Buyback → Scrap Intake → Melting Recovery → Refining → Refined Vault Bullion
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              title="Refresh lineage"
              style={{
                background: 'none',
                border: '1px solid var(--color-border, #333d4f)',
                borderRadius: 6,
                padding: '6px 10px',
                cursor: 'pointer',
                color: 'var(--color-foreground, #f8fafc)',
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                fontSize: 12,
              }}
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              onClick={onClose}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                color: 'var(--color-muted-foreground, #94a3b8)',
                padding: 4,
                borderRadius: 4,
              }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div style={{ padding: 20, overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 20 }}>
          {loading ? (
            <div style={{ padding: '60px 0', textAlign: 'center', color: 'var(--color-muted-foreground, #94a3b8)' }}>
              <RefreshCw size={28} className="animate-spin" style={{ margin: '0 auto 12px', color: 'hsl(var(--primary))' }} />
              <div>Building cryptographic processing lineage graph...</div>
            </div>
          ) : error ? (
            <div
              style={{
                padding: 20,
                borderRadius: 8,
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid #ef4444',
                color: '#ef4444',
                fontSize: 13,
                textAlign: 'center',
              }}
            >
              <AlertTriangle size={24} style={{ margin: '0 auto 8px' }} />
              <div>{error}</div>
            </div>
          ) : !data || data.stages.length === 0 ? (
            <div style={{ padding: '40px 0', textAlign: 'center', color: 'var(--color-muted-foreground, #94a3b8)' }}>
              No processing stages recorded for {identifier} yet.
            </div>
          ) : (
            <>
              {/* Reconciliation & Loss Audit KPI Grid */}
              <div
                style={{
                  background: 'var(--color-background, #141820)',
                  border: '1px solid var(--color-border, #333d4f)',
                  borderRadius: 8,
                  padding: 16,
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Initial Buyback Net</div>
                  <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>
                    {data.reconciliation.inputBuybackNetWeight.toFixed(3)} g
                  </div>
                  <div style={{ fontSize: 11, color: 'hsl(var(--primary))' }}>
                    Fine: {data.reconciliation.inputBuybackFineWeight.toFixed(3)} g
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Recovered Melt Bar</div>
                  <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>
                    {data.reconciliation.recoveredMeltNetWeight.toFixed(3)} g
                  </div>
                  <div style={{ fontSize: 11, color: '#38bdf8' }}>
                    Fine: {data.reconciliation.recoveredMeltFineWeight.toFixed(3)} g
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Final Refined Bullion</div>
                  <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>
                    {data.reconciliation.finalRefinedNetWeight.toFixed(3)} g
                  </div>
                  <div style={{ fontSize: 11, color: '#4ade80' }}>
                    Fine: {data.reconciliation.finalRefinedFineWeight.toFixed(3)} g
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Material Wt Diff</div>
                  <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4, color: '#f59e0b' }}>
                    {data.reconciliation.totalWeightDifference.toFixed(3)} g
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Alloy / slag loss</div>
                </div>

                <div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Fine Gold Diff</div>
                  <div
                    style={{
                      fontSize: 16,
                      fontWeight: 700,
                      marginTop: 4,
                      color: data.reconciliation.totalFineGoldDifference < 0 ? '#ef4444' : '#10b981',
                    }}
                  >
                    {data.reconciliation.totalFineGoldDifference.toFixed(3)} g
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                    Yield: {data.reconciliation.overallRecoveryPercent.toFixed(2)}%
                  </div>
                </div>
              </div>

              {/* Audit Warning if flagged */}
              {data.reconciliation.isFlaggedForAudit && (
                <div
                  style={{
                    background: 'rgba(239, 68, 68, 0.1)',
                    border: '1px solid #ef4444',
                    borderRadius: 8,
                    padding: '12px 16px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    color: '#ef4444',
                    fontSize: 12.5,
                  }}
                >
                  <AlertTriangle size={20} />
                  <div>
                    <span style={{ fontWeight: 700 }}>Supervisory Audit Flagged: </span>
                    {data.reconciliation.flagReason}
                  </div>
                </div>
              )}

              {/* Visual Pipeline Progression Cards */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Layers size={14} style={{ color: 'hsl(var(--primary))' }} />
                  Processing Pipeline Stages
                </div>

                {data.stages.map((stage, idx) => {
                  const isLast = idx === data.stages.length - 1
                  const isCompleted = stage.status === 'COMPLETED' || stage.status === 'RECORDED' || stage.status === 'IN_STOCK'

                  return (
                    <div
                      key={stage.stage + idx}
                      style={{
                        background: 'var(--color-background, #141820)',
                        border: '1px solid var(--color-border, #333d4f)',
                        borderRadius: 8,
                        padding: '14px 18px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                        position: 'relative',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <span
                            style={{
                              width: 26,
                              height: 26,
                              borderRadius: '50%',
                              background: isCompleted ? 'rgba(74, 222, 128, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                              color: isCompleted ? '#4ade80' : '#f59e0b',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: 12,
                              fontWeight: 700,
                            }}
                          >
                            {idx + 1}
                          </span>
                          <div>
                            <span style={{ fontSize: 14, fontWeight: 700 }}>{stage.title}</span>
                            <span style={{ fontSize: 12, color: 'hsl(var(--primary))', marginLeft: 8, fontWeight: 600 }}>
                              [{stage.referenceNumber}]
                            </span>
                          </div>
                        </div>

                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            padding: '2px 8px',
                            borderRadius: 4,
                            background: isCompleted ? 'rgba(74, 222, 128, 0.1)' : 'rgba(245, 158, 11, 0.1)',
                            color: isCompleted ? '#4ade80' : '#f59e0b',
                          }}
                        >
                          {stage.status}
                        </span>
                      </div>

                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                          gap: 10,
                          fontSize: 12,
                          background: 'rgba(255, 255, 255, 0.02)',
                          padding: '10px 12px',
                          borderRadius: 6,
                        }}
                      >
                        <div>
                          <span style={{ color: 'var(--color-muted-foreground)' }}>Net Weight: </span>
                          <span style={{ fontWeight: 600 }}>{stage.netWeight ? `${stage.netWeight.toFixed(3)}g` : '—'}</span>
                        </div>
                        <div>
                          <span style={{ color: 'var(--color-muted-foreground)' }}>Purity: </span>
                          <span style={{ fontWeight: 600 }}>{stage.purity || '—'}</span>
                        </div>
                        <div>
                          <span style={{ color: 'var(--color-muted-foreground)' }}>Fine Gold: </span>
                          <span style={{ fontWeight: 600, color: 'hsl(var(--primary))' }}>
                            {stage.fineWeight ? `${stage.fineWeight.toFixed(3)}g` : '—'}
                          </span>
                        </div>
                        {stage.operatorOrVendor && (
                          <div>
                            <span style={{ color: 'var(--color-muted-foreground)' }}>Responsible: </span>
                            <span style={{ fontWeight: 600 }}>{stage.operatorOrVendor}</span>
                          </div>
                        )}
                        {stage.warehouseOrLocation && (
                          <div>
                            <span style={{ color: 'var(--color-muted-foreground)' }}>Location: </span>
                            <span style={{ fontWeight: 600 }}>{stage.warehouseOrLocation}</span>
                          </div>
                        )}
                        <div>
                          <span style={{ color: 'var(--color-muted-foreground)' }}>Date: </span>
                          <span>{new Date(stage.date).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}</span>
                        </div>
                      </div>

                      {stage.customer && (
                        <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <User size={13} style={{ color: 'hsl(var(--primary))' }} />
                          Customer: <span style={{ color: 'var(--color-foreground)', fontWeight: 600 }}>{stage.customer.name}</span>
                          {stage.customer.phone && ` (${stage.customer.phone})`}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '12px 20px',
            borderTop: '1px solid var(--color-border, #333d4f)',
            display: 'flex',
            justifyContent: 'flex-end',
            background: 'var(--color-background, #141820)',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            className="btn btn-secondary btn-sm"
            style={{ minWidth: 80 }}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

