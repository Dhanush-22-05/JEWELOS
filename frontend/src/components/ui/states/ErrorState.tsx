import { AlertCircle } from 'lucide-react'

export interface ErrorStateProps {
  message: string
  onRetry?: () => void
}

export function ErrorState({ message, onRetry }: ErrorStateProps) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      padding: '48px 24px', background: 'hsl(0, 65%, 98%)', borderRadius: 6, border: '1px solid hsl(0, 65%, 90%)',
      textAlign: 'center'
    }}>
      <div style={{ color: 'hsl(var(--destructive))', marginBottom: 16 }}>
        <AlertCircle size={40} strokeWidth={1.5} />
      </div>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: 'hsl(0, 65%, 35%)', margin: '0 0 8px' }}>
        Failed to load data
      </h3>
      <p style={{ fontSize: 13, color: 'hsl(0, 65%, 40%)', margin: '0 0 20px', maxWidth: 400 }}>
        {message}
      </p>
      {onRetry && (
        <button className="btn btn-secondary btn-sm" onClick={onRetry} style={{ borderColor: 'hsl(0, 65%, 85%)', color: 'hsl(0, 65%, 35%)' }}>
          Try Again
        </button>
      )}
    </div>
  )
}

