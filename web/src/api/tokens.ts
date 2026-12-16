import type { AuthResult, UserView } from './types'

/**
 * Token storage. Access token: memory only. Refresh token and the last user view: localStorage,
 * so a page reload stays logged in (MVP trade-off, see design spec "Auth").
 */
const REFRESH_KEY = 'tms.refreshToken'
const USER_KEY = 'tms.user'

let accessToken: string | null = null

export function getAccessToken(): string | null {
  return accessToken
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_KEY)
}

export function getStoredUser(): UserView | null {
  const raw = localStorage.getItem(USER_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as UserView
  } catch {
    return null
  }
}

export function storeAuth(result: AuthResult): void {
  accessToken = result.accessToken
  localStorage.setItem(REFRESH_KEY, result.refreshToken)
  localStorage.setItem(USER_KEY, JSON.stringify(result.user))
}

export function clearAuth(): void {
  accessToken = null
  localStorage.removeItem(REFRESH_KEY)
  localStorage.removeItem(USER_KEY)
}
