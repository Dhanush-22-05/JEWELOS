import { supabase } from '@/lib/supabase'

const envBase = import.meta.env.VITE_API_BASE_URL
export const BASE_URL = envBase && !envBase.startsWith('/')
  ? envBase.replace(/\/+$/, '')
  : (envBase || '/api/v1').replace(/\/+$/, '')

const ERROR_MAP: Record<string, string> = {
  'TAG_NOT_AVAILABLE': 'This jewellery tag is no longer available for sale.',
  'INSUFFICIENT_STOCK': 'There is not enough stock to fulfill this request.',
  'UNAUTHORIZED_ACTION': 'You do not have permission to perform this action.',
  'INVALID_OTP': 'The OTP entered is incorrect or expired.',
  'VALIDATION_FAILED': 'Please check the form for invalid inputs.',
}

export class ApiError extends Error {
  readonly status: number
  readonly retryAfterSeconds?: number
  readonly code?: string
  readonly data?: any

  constructor(status: number, message: string, retryAfterSeconds?: number, code?: string, data?: any) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.retryAfterSeconds = retryAfterSeconds
    this.code = code
    this.data = data
  }
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    if (res.status === 401) {
      const isPublicPath = typeof window !== 'undefined' && (
        window.location.pathname.startsWith('/feedback') ||
        (window.location.pathname.startsWith('/onboarding') && !window.location.pathname.startsWith('/onboarding/review')) ||
        window.location.pathname.startsWith('/employee-onboarding') ||
        window.location.pathname.startsWith('/apply') ||
        window.location.pathname.startsWith('/careers')
      )
      if (!isPublicPath) {
        // Session expired or unauthorized for internal staff
        sessionStorage.removeItem('jwl_access_token')
        sessionStorage.removeItem('jwl_active_branch_id')
        localStorage.removeItem('jwl_access_token')
        localStorage.removeItem('jwl_user')
        localStorage.removeItem('jwl_active_branch_id')
        await supabase?.auth.signOut()
        window.location.href = '/login'
      }
    }
    let errorMsg = 'An error occurred'
    let retryAfterSeconds: number | undefined
    let errorCode: string | undefined
    let parsedBody: any

    const retryAfterHeader = res.headers.get('Retry-After')
    if (retryAfterHeader) {
      const parsed = parseInt(retryAfterHeader, 10)
      if (!isNaN(parsed) && parsed > 0) retryAfterSeconds = parsed
    }

    try {
      const body = await res.json()
      parsedBody = body
      if (typeof body.retryAfterSeconds === 'number' && body.retryAfterSeconds > 0) {
        retryAfterSeconds = body.retryAfterSeconds
      }
      errorCode = body.errorCode || body.code
      if (body.errors && Array.isArray(body.errors) && body.errors.length > 0) {
        errorMsg = body.errors.map((e: any) => `${e.field ? e.field + ': ' : ''}${e.message}`).join(', ')
      } else if (body.errorDetails && Array.isArray(body.errorDetails) && body.errorDetails.length > 0) {
        errorMsg = body.errorDetails.map((e: any) => `${e.field ? e.field + ': ' : ''}${e.message}`).join(', ')
      } else if (typeof body.message === 'string' && body.message.trim().length > 0) {
        if (body.message.trim().startsWith('[') || body.message.trim().startsWith('{')) {
          try {
            const parsed = JSON.parse(body.message)
            if (Array.isArray(parsed) && parsed.length > 0 && parsed[0]?.message) {
              errorMsg = parsed.map((e: any) => `${e.path?.length ? e.path.join('.') + ': ' : ''}${e.message}`).join(', ')
            } else if (parsed && typeof parsed === 'object' && parsed.message) {
              errorMsg = parsed.message
            } else {
              errorMsg = body.message
            }
          } catch {
            errorMsg = body.message
          }
        } else {
          errorMsg = body.message
        }
      } else if (errorCode && ERROR_MAP[errorCode]) {
        errorMsg = ERROR_MAP[errorCode]
      }

      if (body.code === 'BACKEND_UNAVAILABLE') {
        errorMsg = 'Cannot connect to JewelOS server. Please check your network or ensure the backend server is running on port 3000.'
      } else if (body.code === 'DATABASE_UNAVAILABLE' || (res.status === 503 && body.database === 'disconnected')) {
        errorMsg = 'Database service is temporarily unavailable. Please verify PostgreSQL is running on port 5432.'
      }

      if (typeof errorMsg === 'string' && (
        errorMsg.includes('ConnectorError') ||
        errorMsg.includes('Invalid `prisma.') ||
        errorMsg.includes('PostgresError') ||
        errorMsg.includes('QueryError') ||
        errorMsg.includes('numeric field overflow') ||
        errorMsg.includes("Can't reach database server") ||
        errorMsg.includes('ECONNREFUSED')
      )) {
        if (errorMsg.includes("Can't reach database server") || errorMsg.includes('ECONNREFUSED') || errorMsg.includes('ConnectorError')) {
          errorMsg = 'Database service is temporarily unavailable. Please verify PostgreSQL is running on port 5432.'
        } else if (errorMsg.includes('numeric field overflow') || errorMsg.includes('22003') || errorMsg.includes('precision 12, scale 4')) {
          errorMsg = 'Weight exceeds maximum allowed database limit (99,999,999.999 g). Please verify the entered weights.'
        } else if (res.url.includes('/metrics') || res.url.includes('/dashboard')) {
          errorMsg = 'Failed to load dashboard metrics. Please try again.'
        } else if (res.url.includes('/manufacturing/orders') || res.url.includes('/manufacturing/job-cards') || res.url.includes('/manufacturing/boms')) {
          errorMsg = 'Failed to load manufacturing records. Please try again.'
        } else {
          errorMsg = 'Database operation failed. Please verify that all entered values are valid.'
        }
      }
    } catch {
      // If res.json() threw (e.g. status 413, HTML error page, text payload, network boundary)
      try {
        const rawText = await res.text()
        if (rawText && rawText.length < 500 && !rawText.includes('<!DOCTYPE') && !rawText.includes('<html')) {
          errorMsg = rawText
        } else if (res.status === 413 || (rawText && (rawText.includes('PayloadTooLarge') || rawText.includes('too large')))) {
          errorMsg = 'Uploaded file or payload exceeds the server limit (max 100MB). Please select a smaller file.'
        } else if (res.status === 404) {
          errorMsg = 'Requested resource was not found on the server.'
        } else if (res.status === 403) {
          errorMsg = 'You do not have permission to perform this action.'
        } else if (res.status >= 500) {
          errorMsg = `Server error (${res.status}): Please check backend logs or retry.`
        } else if (res.statusText) {
          errorMsg = `${res.statusText} (HTTP ${res.status})`
        }
      } catch {
        if (res.status === 413) {
          errorMsg = 'Uploaded file exceeds the server limit (max 100MB). Please select a smaller file.'
        } else if (res.statusText) {
          errorMsg = `${res.statusText} (HTTP ${res.status})`
        }
      }
    }
    throw new ApiError(res.status, errorMsg, retryAfterSeconds, errorCode, parsedBody)
  }
  
  // Handle empty responses
  if (res.status === 204) {
    return {} as T
  }
  
  return res.json()
}

async function safeFetch(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init)
  } catch {
    throw new ApiError(0, 'Cannot connect to JewelOS server. Please check your network or ensure the backend server is running on port 3000.')
  }
}

function createHeaders(contentTypeJson = true): Record<string, string> {
  const headers: Record<string, string> = {}
  if (contentTypeJson) {
    headers['Content-Type'] = 'application/json'
  }
  const token = localStorage.getItem('jwl_access_token') || sessionStorage.getItem('jwl_access_token')
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }
  const activeBranchId = localStorage.getItem('jwl_active_branch_id') || sessionStorage.getItem('jwl_active_branch_id')
  if (activeBranchId) {
    headers['x-branch-id'] = activeBranchId
  }
  return headers
}

const toQueryString = (params?: Record<string, string>): string => {
  if (!params) return ''
  const str = new URLSearchParams(params).toString()
  return str ? '?' + str : ''
}

export const apiClient = {
  get: async <T>(endpoint: string, params?: Record<string, string>): Promise<T> => {
    const headers = createHeaders(true)
    const qs = toQueryString(params)
    const res = await safeFetch(`${BASE_URL}${endpoint}${qs}`, {
      headers,
      cache: 'no-store',
    })
    return handleResponse<T>(res)
  },

  getBlob: async (endpoint: string): Promise<Blob> => {
    const headers = createHeaders(false)
    const res = await safeFetch(`${BASE_URL}${endpoint}`, {
      headers,
      cache: 'no-store',
    })
    if (!res.ok) {
      await handleResponse<unknown>(res)
    }
    return res.blob()
  },

  post: async <T>(endpoint: string, data?: unknown, params?: Record<string, string>): Promise<T> => {
    const headers = createHeaders(true)
    const qs = toQueryString(params)
    const res = await safeFetch(`${BASE_URL}${endpoint}${qs}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(data)
    })
    return handleResponse<T>(res)
  },

  put: async <T>(endpoint: string, data?: unknown, params?: Record<string, string>): Promise<T> => {
    const headers = createHeaders(true)
    const qs = toQueryString(params)
    const res = await safeFetch(`${BASE_URL}${endpoint}${qs}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify(data)
    })
    return handleResponse<T>(res)
  },

  patch: async <T>(endpoint: string, data?: unknown, params?: Record<string, string>): Promise<T> => {
    const headers = createHeaders(true)
    const qs = toQueryString(params)
    const res = await safeFetch(`${BASE_URL}${endpoint}${qs}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(data)
    })
    return handleResponse<T>(res)
  },

  delete: async <T>(endpoint: string): Promise<T> => {
    const headers = createHeaders(false)
    const res = await safeFetch(`${BASE_URL}${endpoint}`, {
      method: 'DELETE',
      headers
    })
    return handleResponse<T>(res)
  },

  postForm: async <T>(endpoint: string, formData: FormData): Promise<T> => {
    const headers = createHeaders(false)
    const res = await safeFetch(`${BASE_URL}${endpoint}`, {
      method: 'POST',
      headers,
      body: formData,
    })
    return handleResponse<T>(res)
  },

  downloadFile: async (endpoint: string, fallbackName = 'download'): Promise<void> => {
    const headers = createHeaders(false)
    const res = await safeFetch(`${BASE_URL}${endpoint}`, { headers, cache: 'no-store' })
    if (!res.ok) {
      await handleResponse<unknown>(res)
      return
    }
    const disposition = res.headers.get('Content-Disposition') || ''
    const match = disposition.match(/filename="?([^";]+)"?/i)
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = match?.[1] || fallbackName
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

