import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface RefiningDialogShellProps {
  title: string
  subtitle?: string
  onClose: () => void
  size?: 'large' | 'medium'
  children: ReactNode
}

export function RefiningDialogShell({
  title,
  subtitle,
  onClose,
  size = 'large',
  children,
}: RefiningDialogShellProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const headingId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (!dialog.open) {
      try {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal()
        } else {
          dialog.setAttribute('open', '')
        }
      } catch {
        dialog.setAttribute('open', '')
      }
    }

    const handleCancel = (e: Event) => {
      e.preventDefault()
      onClose()
    }
    dialog.addEventListener('cancel', handleCancel)
    return () => {
      dialog.removeEventListener('cancel', handleCancel)
      try {
        if (typeof dialog.close === 'function' && dialog.open) {
          dialog.close()
        } else {
          dialog.removeAttribute('open')
        }
      } catch {
        dialog.removeAttribute('open')
      }
    }
  }, [onClose])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      className={`refining-dialog ${size === 'medium' ? 'refining-dialog--medium' : ''}`}
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          onClose()
        }
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '14px 20px',
          borderBottom: '1px solid var(--color-border)',
          background: 'var(--color-card)',
          flexShrink: 0,
        }}
      >
        <div>
          <h3 id={headingId} style={{ margin: 0, fontSize: 16, fontWeight: 700, color: 'var(--color-foreground)' }}>
            {title}
          </h3>
          {subtitle && (
            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>{subtitle}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 30,
            height: 30,
            borderRadius: 6,
            border: '1px solid var(--color-border)',
            background: 'var(--color-card)',
            color: 'var(--color-muted-foreground)',
            cursor: 'pointer',
          }}
        >
          <X size={16} />
        </button>
      </div>
      <div className="refining-dialog__body">{children}</div>
    </dialog>
  )
}
