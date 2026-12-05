import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { loginApi, logoutApi, type AuthResponse, type AuthUser, type LoginRequest } from '@/api/authApi'

interface AuthContextValue {
  user: AuthUser | null
  token: string | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (data: LoginRequest) => Promise<string>
  logout: () => Promise<void>
  hasPermission: (permission: string) => boolean
}

import { BASE_URL } from '@/api/apiClient'

export const AuthContext = createContext<AuthContextValue | null>(null)
const API_BASE = BASE_URL

export function roleToDefaultRoute(role: string): string {
  switch (role) {
    case 'SALESPERSON': return '/pos'
    case 'ACCOUNTANT': return '/accounting'
    case 'KARIGAR_MANAGER': return '/karigars'
    case 'VIEWER': return '/reports'
    default: return '/'
  }
}

async function loadApplicationProfile(accessToken: string): Promise<AuthUser | null> {
  try {
    const response = await fetch(API_BASE + '/auth/me', {
      headers: { Authorization: 'Bearer ' + accessToken },
      cache: 'no-store',
    })
    if (!response.ok) return null
    const body = await response.json() as { user?: AuthUser }
    return body.user && typeof body.user.id === 'string' && typeof body.user.role === 'string' ? body.user : null
  } catch {
    return null
  }
}

function saveApplicationSession(accessToken: string, user: AuthUser) {
  localStorage.setItem('jwl_access_token', accessToken)
  sessionStorage.setItem('jwl_access_token', accessToken)
  localStorage.setItem('jwl_user', JSON.stringify(user))

  // Sanitize stored active branch against the authenticated user's authorized branches
  const storedActiveBranch = localStorage.getItem('jwl_active_branch_id')
  const userBranches = user.authorizedBranches || []
  const isAuthorized = Boolean(user.isOrgAdmin) || (storedActiveBranch && userBranches.some(b => b.id === storedActiveBranch))

  if (!isAuthorized) {
    const fallbackBranchId = user.branchId || userBranches[0]?.id || ''
    if (fallbackBranchId) {
      localStorage.setItem('jwl_active_branch_id', fallbackBranchId)
      sessionStorage.setItem('jwl_active_branch_id', fallbackBranchId)
    } else {
      localStorage.removeItem('jwl_active_branch_id')
      sessionStorage.removeItem('jwl_active_branch_id')
    }
  }
}

function clearApplicationSession() {
  localStorage.removeItem('jwl_access_token')
  localStorage.removeItem('jwl_user')
  localStorage.removeItem('jwl_refresh_token')
  localStorage.removeItem('jwl_active_branch_id')
  sessionStorage.removeItem('jwl_access_token')
  sessionStorage.removeItem('jwl_active_branch_id')
}

function saveLegacySession(session: AuthResponse) {
  saveApplicationSession(session.accessToken, session.user)
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [isLoading, setLoading] = useState(true)
  const suppressNextSignOut = useRef(false)
  const sessionCheck = useRef(0)

  const applySupabaseSession = useCallback(async (session: Session | null, checkId: number) => {
    if (checkId !== sessionCheck.current) return
    if (!session) {
      clearApplicationSession()
      setUser(null)
      setToken(null)
      return
    }
    const profile = await loadApplicationProfile(session.access_token)
    if (checkId !== sessionCheck.current) return
    if (!profile) {
      clearApplicationSession()
      setUser(null)
      setToken(null)
      return
    }
    saveApplicationSession(session.access_token, profile)
    setUser(profile)
    setToken(session.access_token)
  }, [])

  const restoreLegacySession = useCallback(async () => {
    const savedToken = localStorage.getItem('jwl_access_token') || sessionStorage.getItem('jwl_access_token')
    if (!savedToken) {
      setUser(null)
      setToken(null)
      return
    }
    const profile = await loadApplicationProfile(savedToken)
    if (!profile) {
      clearApplicationSession()
      setUser(null)
      setToken(null)
      return
    }
    saveApplicationSession(savedToken, profile)
    setUser(profile)
    setToken(savedToken)
  }, [])

  useEffect(() => {
    let active = true
    if (!supabase) {
      void restoreLegacySession().finally(() => { if (active) setLoading(false) })
      return () => { active = false }
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active || (event === 'SIGNED_OUT' && suppressNextSignOut.current)) return
      if (event === 'INITIAL_SESSION' && !session) return
      if (event === 'SIGNED_OUT') {
        sessionCheck.current += 1
        clearApplicationSession()
        setUser(null)
        setToken(null)
        return
      }
      const checkId = ++sessionCheck.current
      queueMicrotask(() => { if (active) void applySupabaseSession(session, checkId) })
    })

    void supabase.auth.getSession().then(async ({ data, error }) => {
      if (error) console.error('Unable to restore authentication session:', error.message)
      if (!active) return
      if (data.session) {
        const checkId = ++sessionCheck.current
        await applySupabaseSession(data.session, checkId)
      }
      else await restoreLegacySession()
    }).finally(() => { if (active) setLoading(false) })

    return () => { active = false; subscription.unsubscribe() }
  }, [applySupabaseSession, restoreLegacySession])

  const login = useCallback(async ({ email, password }: LoginRequest) => {
    // 1. Primary: JewelOS local Node.js/Express + PostgreSQL authentication
    try {
      const legacy = await loginApi({ email, password })
      saveLegacySession(legacy)
      setUser(legacy.user)
      setToken(legacy.accessToken)
      return roleToDefaultRoute(legacy.user.role)
    } catch (localError: any) {
      // If the backend server is unreachable (network failure / server down), provide actionable message
      const isNetworkError =
        localError?.code === 'NETWORK_ERROR' ||
        localError?.message?.toLowerCase().includes('failed to fetch') ||
        localError?.message?.toLowerCase().includes('networkerror') ||
        localError?.status === 0

      if (isNetworkError) {
        throw new Error(
          localError?.message && !localError.message.toLowerCase().includes('failed to fetch')
            ? localError.message
            : 'Cannot connect to JewelOS server. Please ensure the backend server is running on port 3000.',
        )
      }

      if (localError?.code === 'DATABASE_UNAVAILABLE' || localError?.code === 'AUTH_UNAVAILABLE' || localError?.status === 503) {
        throw new Error(
          'Database service is temporarily unavailable. Please verify PostgreSQL is running on port 5432.',
        )
      }

      if (localError?.code === 'INVALID_CREDENTIALS' || localError?.status === 401) {
        // If Supabase fallback is not configured or fails, report invalid credentials
        if (!supabase) {
          throw new Error('Invalid email or password.')
        }
      }

      // 2. Fallback: If local authentication returned an auth error, check if a Supabase session is configured
      if (supabase && localError?.status === 401) {
        try {
          const { data, error } = await supabase.auth.signInWithPassword({ email, password })
          if (error) throw error
          if (data.session) {
            const checkId = ++sessionCheck.current
            const profile = await loadApplicationProfile(data.session.access_token)
            if (profile) {
              if (checkId !== sessionCheck.current) throw new Error('Authentication changed while signing in. Try again.')
              saveApplicationSession(data.session.access_token, profile)
              setUser(profile)
              setToken(data.session.access_token)
              return roleToDefaultRoute(profile.role)
            }
            throw new Error('This Supabase identity is not linked to an approved JewelOS account.')
          }
          throw new Error('Complete the email confirmation step before signing in.')
        } catch (supabaseError) {
          const message = localError?.message || (supabaseError instanceof Error ? supabaseError.message : 'Invalid email or password.')
          throw new Error(message)
        }
      }

      const message = localError?.message || 'Invalid email or password.'
      throw new Error(message)
    }
  }, [])

  const logout = useCallback(async () => {
    const activeToken = token
    sessionCheck.current += 1
    if (supabase) {
      suppressNextSignOut.current = true
      try { await supabase.auth.signOut() } finally { suppressNextSignOut.current = false }
    }
    if (activeToken) await logoutApi(activeToken)
    clearApplicationSession()
    setUser(null)
    setToken(null)
  }, [token])

  const hasPermission = useCallback((permission: string) => user?.permissions.includes(permission) ?? false, [user])

  return <AuthContext.Provider value={{ user, token, isAuthenticated: Boolean(token && user), isLoading, login, logout, hasPermission }}>
    {!isSupabaseConfigured && !isLoading && <div role="alert" style={{ position: 'fixed', inset: '0 0 auto', zIndex: 9999, padding: 12, background: '#7f1d1d', color: 'white', textAlign: 'center' }}>
      Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to frontend/.env.local.
    </div>}
    {children}
  </AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

export function useHasPermission(permission: string): boolean {
  return useAuth().hasPermission(permission)
}
