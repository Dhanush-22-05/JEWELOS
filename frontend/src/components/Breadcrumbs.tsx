import { useLocation, Link, useNavigate } from 'react-router-dom'
import { ChevronRight, Home, ArrowLeft } from 'lucide-react'
import { getCanonicalBreadcrumbs } from '@/config/navigation'

export function Breadcrumbs() {
  const location = useLocation()
  const navigate = useNavigate()
  const crumbs = getCanonicalBreadcrumbs(location.pathname)

  if (crumbs.length <= 1) return null

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1)
    } else {
      navigate('/')
    }
  }

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        marginBottom: '12px',
      }}
    >
      <button
        type="button"
        onClick={handleBack}
        title="Go back to previous page"
        aria-label="Go back"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: '4px',
          padding: '2px 8px',
          cursor: 'pointer',
          color: 'var(--color-muted-foreground)',
          fontSize: '11.5px',
          fontWeight: 500,
          transition: 'all 0.15s ease',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.color = 'var(--color-foreground)'
          e.currentTarget.style.borderColor = 'hsl(var(--primary))'
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.color = 'var(--color-muted-foreground)'
          e.currentTarget.style.borderColor = 'var(--color-border)'
        }}
      >
        <ArrowLeft size={13} />
        <span>Back</span>
      </button>

      <div style={{ width: '1px', height: '12px', background: 'var(--color-border)', margin: '0 2px' }} />

      <nav
        aria-label="Breadcrumb"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          fontSize: '12px',
          color: 'var(--color-muted-foreground)',
        }}
      >
      <Link
        to="/"
        style={{
          display: 'flex',
          alignItems: 'center',
          color: 'var(--color-muted-foreground)',
          textDecoration: 'none',
        }}
        onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--color-foreground)')}
        onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--color-muted-foreground)')}
      >
        <Home size={13} />
      </Link>
      {crumbs.slice(1).map((crumb, idx) => {
        const isLast = idx === crumbs.length - 2
        return (
          <div key={crumb.href + idx} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <ChevronRight size={12} style={{ opacity: 0.6 }} />
            {isLast ? (
              <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{crumb.label}</span>
            ) : (
              <Link
                to={crumb.href}
                style={{
                  color: 'var(--color-muted-foreground)',
                  textDecoration: 'none',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--color-foreground)')}
                onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--color-muted-foreground)')}
              >
                {crumb.label}
              </Link>
            )}
          </div>
        )
      })}
    </nav>
    </div>
  )
}

