import { FolderOpen } from 'lucide-react'

export interface EmptyStateProps {
  title?: string
  message: string
  action?: React.ReactNode
}

export function EmptyState({ title = 'No Data', message, action }: EmptyStateProps) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      padding: '48px 24px', background: 'var(--color-card)', borderRadius: 6, border: '1px solid hsl(var(--border))',
      textAlign: 'center'
    }}>
      <div style={{ color: 'hsl(220,9%,75%)', marginBottom: 16 }}>
        <FolderOpen size={48} strokeWidth={1.5} />
      </div>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: 'hsl(var(--foreground))', margin: '0 0 8px' }}>
        {title}
      </h3>
      <p style={{ fontSize: 13, color: 'hsl(var(--muted-foreground))', margin: '0 0 20px', maxWidth: 400 }}>
        {message}
      </p>
      {action && <div>{action}</div>}
    </div>
  )
}

