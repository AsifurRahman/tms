import type { ApiErrorBody, ErrorCode } from './types'

/** Thrown by the api client for any non-2xx response (and for network failures, code NETWORK). */
export class ApiError extends Error {
  readonly status: number
  readonly code: ErrorCode | 'NETWORK' | (string & {})

  constructor(status: number, body: ApiErrorBody) {
    super(body.message)
    this.name = 'ApiError'
    this.status = status
    this.code = body.code
  }
}

export function isApiError(e: unknown, code?: string): e is ApiError {
  return e instanceof ApiError && (code === undefined || e.code === code)
}
