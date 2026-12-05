/**
 * Auth API contract — /api/v1/auth
 * Connects to the Express backend. All fields documented.
 */

import { BASE_URL } from './apiClient'

// ─── Health check probe ───────────────────────────────────────────────────────

export async function checkBackendHealthProbe(): Promise<{ serverUp: boolean; databaseDown: boolean }> {
  try {
    const healthUrl = BASE_URL.startsWith('http')
      ? `${BASE_URL.replace(/\/api\/v1\/?$/, '')}/health/db`
      : '/health/db'
    const res = await fetch(healthUrl, { method: 'GET', signal: AbortSignal.timeout(1500) })
    if (res.status === 503) {
      return { serverUp: true, databaseDown: true }
    }
    return { serverUp: res.ok, databaseDown: false }
  } catch {
    return { serverUp: false, databaseDown: false }
  }
}

// ─── Types ───────────────────────────────────────────────────────────────────

export type UserRole =
  | 'OWNER'
  | 'ADMIN'
  | 'MANAGER'
  | 'EMPLOYEE'
  | 'WATCHMAN'
  | 'SALESPERSON'
  | 'ACCOUNTANT'
  | 'KARIGAR_MANAGER'
  | 'VIEWER'

export interface LoginRequest {
  email: string
  password: string
}

export interface AuthUser {
  id: string
  firstName: string
  lastName: string
  name?: string
  email: string
  role: UserRole
  branchId: string | null
  branchName: string | null
  permissions: string[]
  isOrgAdmin?: boolean
  authorizedBranches?: Array<{ id: string; name: string; code: string; status: string }>
}

export interface AuthResponse {
  accessToken: string
  refreshToken: string
  expiresIn: number          // seconds
  user: AuthUser
}

export interface ApiError {
  code: string               // e.g. INVALID_CREDENTIALS, ACCOUNT_LOCKED
  message: string
  status: number
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function handleResponse<T>(res: Response): Promise<T> {
  if (res.ok) return res.json() as Promise<T>

  let err: ApiError
  try {
    err = await res.json()
  } catch {
    err = {
      code: 'UNKNOWN_ERROR',
      message: `Server error: ${res.status} ${res.statusText}`,
      status: res.status,
    }
  }
  throw err
}

// ─── Auth endpoints ───────────────────────────────────────────────────────────

/** POST /api/v1/auth/login */
export async function loginApi(data: LoginRequest): Promise<AuthResponse> {
  const maxAttempts = 3
  let lastError: ApiError | null = null

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let res: Response
    try {
      res = await fetch(`${BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
    } catch {
      const probe = await checkBackendHealthProbe()
      if (probe.serverUp && probe.databaseDown) {
        lastError = {
          code: 'DATABASE_UNAVAILABLE',
          message: 'Database service is temporarily unavailable. Please verify PostgreSQL is running on port 5432.',
          status: 503,
        }
      } else {
        lastError = {
          code: 'NETWORK_ERROR',
          message: 'Cannot connect to JewelOS server. Please check your network or ensure the backend server is running on port 3000.',
          status: 0,
        }
      }
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, attempt * 600))
        continue
      }
      throw lastError
    }

    if (res.status === 503) {
      try {
        const body = await res.json()
        if (body.code === 'BACKEND_UNAVAILABLE') {
          lastError = {
            code: 'NETWORK_ERROR',
            message: 'Cannot connect to JewelOS server. Please check your network or ensure the backend server is running on port 3000.',
            status: 0,
          }
        } else {
          lastError = {
            code: 'DATABASE_UNAVAILABLE',
            message: 'Database service is temporarily unavailable. Please verify PostgreSQL is running on port 5432.',
            status: 503,
          }
        }
      } catch {
        lastError = {
          code: 'DATABASE_UNAVAILABLE',
          message: 'Database service is temporarily unavailable. Please verify PostgreSQL is running on port 5432.',
          status: 503,
        }
      }

      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, attempt * 600))
        continue
      }
      throw lastError
    }

    return handleResponse<AuthResponse>(res)
  }

  throw lastError || {
    code: 'DATABASE_UNAVAILABLE',
    message: 'Database service is temporarily unavailable. Please verify PostgreSQL is running on port 5432.',
    status: 503,
  }
}

/** POST /api/v1/auth/logout */
export async function logoutApi(accessToken: string): Promise<void> {
  try {
    await fetch(`${BASE_URL}/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
  } catch {
    // Best-effort logout — clear local state regardless
  }
}

/** POST /api/v1/auth/refresh */
export async function refreshTokenApi(refreshToken: string): Promise<AuthResponse> {
  let res: Response
  try {
    res = await fetch(`${BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    })
  } catch (err: unknown) {
    throw {
      code: 'NETWORK_ERROR',
      message: 'Cannot connect to JewelOS server. Please check your network or ensure the backend server is running on port 3000.',
      status: 0,
    } as ApiError
  }
  return handleResponse<AuthResponse>(res)
}
