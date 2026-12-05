export class AppError extends Error {
  public readonly statusCode: number
  public readonly status: number
  public readonly errorCode: string
  public readonly details?: unknown
  public readonly isOperational: boolean

  constructor(message: string, statusCode = 500, errorCode = 'INTERNAL_ERROR', details?: unknown) {
    super(message)
    Object.setPrototypeOf(this, new.target.prototype)
    this.name = this.constructor.name
    this.statusCode = statusCode
    this.status = statusCode
    this.errorCode = errorCode
    this.details = details
    this.isOperational = true
    Error.captureStackTrace(this, this.constructor)
  }
}

export class BadRequestError extends AppError {
  constructor(message = 'Invalid request details.', details?: unknown) {
    super(message, 400, 'INVALID_REQUEST', details)
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication is required.', errorCode = 'UNAUTHORIZED', details?: unknown) {
    super(message, 401, errorCode, details)
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to perform this action.', errorCode = 'FORBIDDEN', details?: unknown) {
    super(message, 403, errorCode, details)
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Requested resource was not found.', errorCode = 'NOT_FOUND', details?: unknown) {
    super(message, 404, errorCode, details)
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Resource already exists or conflicting state detected.', errorCode = 'CONFLICT', details?: unknown) {
    super(message, 409, errorCode, details)
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Validation failed.', details?: unknown) {
    super(message, 422, 'VALIDATION_ERROR', details)
  }
}

export class DatabaseUnavailableError extends AppError {
  constructor(message = 'Database service is temporarily unavailable.', details?: unknown) {
    super(message, 503, 'DATABASE_UNAVAILABLE', details)
  }
}

export class TooManyRequestsError extends AppError {
  public readonly retryAfterSeconds: number

  constructor(message = 'Too many requests. Please wait before retrying.', retryAfterSeconds = 60, details?: unknown) {
    super(message, 429, 'RATE_LIMIT_EXCEEDED', details)
    this.retryAfterSeconds = retryAfterSeconds
  }
}


