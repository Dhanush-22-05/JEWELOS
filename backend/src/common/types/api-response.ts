export interface ApiMeta {
  page?: number | undefined
  limit?: number | undefined
  total?: number | undefined
  totalPages?: number | undefined
  requestId?: string | undefined
  [key: string]: unknown
}

export interface ApiErrorDetail {
  field?: string | undefined
  message: string
  code?: string | undefined
}

export interface ApiResponse<T = unknown> {
  success: boolean
  data?: T | undefined
  message?: string | undefined
  meta?: ApiMeta | undefined
  code?: string | undefined
  errors?: ApiErrorDetail[] | undefined
}

export function createSuccessResponse<T>(data: T, message?: string, meta?: ApiMeta): ApiResponse<T> {
  return {
    success: true,
    data,
    ...(message !== undefined ? { message } : {}),
    ...(meta !== undefined ? { meta } : {}),
  }
}

export function createErrorResponse(message: string, code = 'INTERNAL_ERROR', errors?: ApiErrorDetail[], meta?: ApiMeta): ApiResponse<never> {
  return {
    success: false,
    message,
    code,
    ...(errors && errors.length > 0 ? { errors } : {}),
    ...(meta !== undefined ? { meta } : {}),
  }
}

