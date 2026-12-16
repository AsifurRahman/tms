import { ApiError } from './errors'
import { clearAuth, getAccessToken, getRefreshToken, storeAuth } from './tokens'
import type { ApiErrorBody, AuthResult } from './types'

/**
 * Low-level fetch wrapper. Feature code should use the typed functions in endpoints.ts instead.
 * - Sends the in-memory access token.
 * - On 401: refreshes once (shared in-flight promise, because refresh rotates the token) and retries;
 *   if the refresh fails, clears auth and calls the onAuthLost handler (AuthProvider sends the user to login).
 * - Non-2xx -> throws ApiError with the backend {code, message}.
 */

let onAuthLost: () => void = () => {}
export function setOnAuthLost(handler: () => void): void {
  onAuthLost = handler
}

let refreshing: Promise<AuthResult | null> | null = null

/** Refresh the tokens with the stored refresh token. Returns null if not possible. Concurrent callers share one request. */
export function refreshTokens(): Promise<AuthResult | null> {
  if (refreshing) return refreshing
  const refreshToken = getRefreshToken()
  if (!refreshToken) return Promise.resolve(null)
  refreshing = (async () => {
    try {
      const res = await fetch('/api/v1/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      })
      if (!res.ok) return null
      const result = (await res.json()) as AuthResult
      storeAuth(result)
      return result
    } catch {
      return null
    } finally {
      refreshing = null
    }
  })()
  return refreshing
}

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE'

async function send(method: Method, path: string, body: unknown, auth: boolean): Promise<Response> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const token = getAccessToken()
  if (auth && token) headers.Authorization = `Bearer ${token}`
  try {
    return await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  } catch {
    throw new ApiError(0, { code: 'NETWORK', message: 'Network error' })
  }
}

async function toError(res: Response): Promise<ApiError> {
  let body: ApiErrorBody = { code: res.status === 401 ? 'UNAUTHORIZED' : 'INTERNAL', message: res.statusText }
  try {
    const json = (await res.json()) as Partial<ApiErrorBody>
    if (json && typeof json.code === 'string') body = { code: json.code, message: json.message ?? '' }
  } catch {
    // non-JSON error body
  }
  return new ApiError(res.status, body)
}

/** Request JSON. `auth: false` for login/refresh. Returns undefined for 204. */
export async function request<T>(method: Method, path: string, body?: unknown, opts: { auth?: boolean } = {}): Promise<T> {
  const auth = opts.auth ?? true
  let res = await send(method, path, body, auth)
  if (res.status === 401 && auth) {
    const refreshed = await refreshTokens()
    if (!refreshed) {
      clearAuth()
      onAuthLost()
      throw await toError(res)
    }
    res = await send(method, path, body, auth)
    if (res.status === 401) {
      clearAuth()
      onAuthLost()
    }
  }
  if (!res.ok) throw await toError(res)
  if (res.status === 204) return undefined as T
  const text = await res.text()
  return (text ? JSON.parse(text) : undefined) as T
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  del: <T = void>(path: string) => request<T>('DELETE', path),
}

/** Build a query string, skipping undefined/null values. */
export function qs(params: Record<string, string | number | undefined | null>): string {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) p.set(k, String(v))
  const s = p.toString()
  return s ? `?${s}` : ''
}
