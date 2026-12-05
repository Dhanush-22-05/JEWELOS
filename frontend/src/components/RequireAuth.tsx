import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@/store/AuthContext'

interface Props {
  children?: React.ReactNode
  /** Optional: restrict to specific roles */
  roles?: string[]
}

/** Wraps protected routes — redirects to /login if unauthenticated */
export function RequireAuth({ children, roles }: Props) {
  const { isAuthenticated, isLoading, user } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div style={{
        display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center',
        fontSize: 13, color: 'var(--color-muted-foreground)',
      }}>
        Loading…
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  if (roles && user && !roles.includes(user.role)) {
    return <Navigate to="/" replace />
  }

  // If children is provided (e.g. wrapping AppShell), render it; else render Outlet
  return children ? <>{children}</> : <Outlet />
}

