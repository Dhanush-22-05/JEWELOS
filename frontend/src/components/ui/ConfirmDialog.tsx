import { AlertTriangle } from 'lucide-react'

export interface ConfirmDialogProps {
  isOpen: boolean
  title?: string
  message?: string
  onConfirm: () => void
  onCancel: () => void
  isDangerous?: boolean
}

export function ConfirmDialog({
  isOpen,
  title = 'Confirm Action',
  message = 'You are about to delete this record. This action may require approval.',
  onConfirm,
  onCancel,
  isDangerous = true,
}: ConfirmDialogProps) {
  if (!isOpen) return null

  return (
    <>
      <div 
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 100 }} 
        onClick={onCancel}
      />
      <div style={{
        position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
        background: 'var(--color-card)', borderRadius: 8, padding: 24, width: 400, maxWidth: '90vw',
        zIndex: 101, boxShadow: '0 10px 25px rgba(0,0,0,0.1)'
      }}>
        <div style={{ display: 'flex', gap: 16, marginBottom: 24 }}>
          {isDangerous && (
            <div style={{ 
              width: 40, height: 40, borderRadius: '50%', background: 'hsl(0, 65%, 95%)', 
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 
            }}>
              <AlertTriangle size={20} color="hsl(0, 65%, 50%)" />
            </div>
          )}
          <div>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 8px', color: 'hsl(var(--foreground))' }}>
              {title}
            </h2>
            <p style={{ fontSize: 13, color: 'hsl(var(--muted-foreground))', margin: 0, lineHeight: 1.5 }}>
              {message}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button className="btn btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button 
            className={`btn ${isDangerous ? 'btn-destructive' : 'btn-primary'}`} 
            onClick={() => { onConfirm(); onCancel() }}
          >
            Confirm
          </button>
        </div>
      </div>
    </>
  )
}

