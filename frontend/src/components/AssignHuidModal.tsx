import React, { useState } from 'react'
import { ShieldCheck, AlertCircle, X, Info } from 'lucide-react'
import { useAssignHuid, type TagItem } from '@/api/tagApi'
import { toast } from 'sonner'

interface AssignHuidModalProps {
  isOpen: boolean
  tag: TagItem | null
  onClose: () => void
  onSuccess?: (updatedTag: TagItem) => void
}

export function AssignHuidModal({ isOpen, tag, onClose, onSuccess }: AssignHuidModalProps) {
  const [officialHuid, setOfficialHuid] = useState('')
  const [error, setError] = useState<string | null>(null)

  const assignHuidMutation = useAssignHuid()

  if (!isOpen || !tag) return null

  const handleOfficialHuidChange = (val: string) => {
    const cleaned = val.trim().toUpperCase()
    setOfficialHuid(cleaned)
    if (cleaned && !/^[A-Z0-9]{6}$/.test(cleaned)) {
      setError('HUID must be exactly 6 alphanumeric characters (e.g. AB12CD)')
    } else {
      setError(null)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    const cleaned = officialHuid.trim().toUpperCase()
    if (!cleaned || cleaned.length !== 6 || !/^[A-Z0-9]{6}$/.test(cleaned)) {
      setError('Please enter a valid 6-character alphanumeric BIS HUID (e.g. AB12CD).')
      return
    }

    try {
      const updatedTag = await assignHuidMutation.mutateAsync({
        id: tag.id,
        payload: {
          mode: 'ASSIGN_OFFICIAL',
          huid: cleaned,
        },
      })
      toast.success(`Official BIS HUID '${updatedTag.huid}' assigned to Tag '${tag.tagNumber}'.`)
      onSuccess?.(updatedTag)
      onClose()
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to assign HUID.'
      setError(msg)
    }
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.65)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1050,
        padding: 16,
      }}
    >
      <div
        style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 12,
          width: '100%',
          maxWidth: 480,
          boxShadow: '0 20px 40px rgba(0,0,0,0.4)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--color-border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
              Assign BIS Hallmark HUID
            </h3>
            <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
              Tag: <strong>{tag.tagNumber}</strong> ({tag.metal} {tag.category}, {tag.grossWeight}g)
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--color-muted-foreground)',
              cursor: 'pointer',
              padding: 4,
            }}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {error && (
            <div
              style={{
                padding: '8px 12px',
                borderRadius: 6,
                background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)',
                color: 'hsl(var(--destructive))',
                fontSize: 12,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <AlertCircle size={14} /> {error}
            </div>
          )}

          <div
            style={{
              padding: '10px 14px',
              borderRadius: 8,
              border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)',
              background: 'color-mix(in srgb, hsl(var(--primary)) 8%, transparent)',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <ShieldCheck size={20} style={{ color: 'hsl(var(--primary))', flexShrink: 0 }} />
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-foreground)' }}>
                Official BIS Hallmark Registration
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                Assign the genuine 6-character laser mark issued by the Assaying and Hallmarking Centre (AHC).
              </div>
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              BIS Hallmark Unique ID (6 Characters) <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
            </label>
            <input
              data-testid="assign-official-huid-input"
              type="text"
              required
              maxLength={6}
              placeholder="e.g. AB12CD"
              value={officialHuid}
              onChange={(e) => handleOfficialHuidChange(e.target.value)}
              style={{
                width: '100%',
                height: 40,
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
                fontSize: 15,
                fontFamily: 'monospace',
                fontWeight: 700,
                letterSpacing: '1.5px',
                boxSizing: 'border-box',
              }}
            />
            <p style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', margin: '6px 0 0', lineHeight: 1.4 }}>
              Enter the exact 6-character laser alphanumeric code stamped by the Assaying and Hallmarking Centre (AHC). Internal draft fabrication is disabled to ensure regulatory compliance.
            </p>
          </div>

          <div
            style={{
              padding: '8px 10px',
              borderRadius: 6,
              background: 'var(--color-muted, #f8fafc)',
              border: '1px solid var(--color-border)',
              fontSize: 11,
              color: 'var(--color-muted-foreground)',
              display: 'flex',
              alignItems: 'flex-start',
              gap: 6,
            }}
          >
            <Info size={14} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>
              If an authorized AHC electronic interface is available, the assigned HUID is verified automatically; otherwise, enter the stamped hallmark code exactly as indicated on the assay delivery memo.
            </span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary btn-sm"
              style={{ height: 38, padding: '0 16px' }}
            >
              Cancel
            </button>
            <button
              data-testid="assign-huid-submit-btn"
              type="submit"
              disabled={assignHuidMutation.isPending}
              className="btn btn-primary btn-sm"
              style={{ height: 38, padding: '0 20px' }}
            >
              {assignHuidMutation.isPending ? 'Saving...' : 'Assign Official HUID'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
