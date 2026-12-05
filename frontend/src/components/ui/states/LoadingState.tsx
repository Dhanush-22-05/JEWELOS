export function LoadingState() {
  return (
    <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 12, background: 'var(--color-card)', borderRadius: 6, border: '1px solid hsl(var(--border))' }}>
      <div className="skeleton" style={{ height: 36, width: '30%', borderRadius: 4 }} />
      <div className="skeleton" style={{ height: 40, width: '100%', borderRadius: 4, marginTop: 12 }} />
      <div className="skeleton" style={{ height: 40, width: '100%', borderRadius: 4 }} />
      <div className="skeleton" style={{ height: 40, width: '100%', borderRadius: 4 }} />
      <div className="skeleton" style={{ height: 40, width: '100%', borderRadius: 4 }} />
    </div>
  )
}

