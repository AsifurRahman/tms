import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { refreshTokens, setOnAuthLost } from '../api/client'
import { getCashPosition, login as apiLogin, qk } from '../api/endpoints'
import { fakeCounter, fakeOperatorName } from '../api/fake'
import { clearAuth, getRefreshToken } from '../api/tokens'
import type { Role, UserView } from '../api/types'
import { useI18n } from '../i18n/I18nProvider'

type Status = 'loading' | 'anonymous' | 'authenticated'

interface AuthState {
  status: Status
  user: UserView | null
  login: (phone: string, password: string) => Promise<UserView>
  logout: () => void
}

const AuthContext = createContext<AuthState | null>(null)

/**
 * Session state. On start, if a refresh token is stored, it is exchanged for a fresh access token;
 * the refresh response also carries the user, so no "who am I" call is needed after a reload.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<Status>(() => (getRefreshToken() ? 'loading' : 'anonymous'))
  const [user, setUser] = useState<UserView | null>(null)

  const dropSession = useCallback(() => {
    clearAuth()
    setUser(null)
    setStatus('anonymous')
    queryClient.clear()
  }, [queryClient])

  useEffect(() => {
    setOnAuthLost(dropSession)
    if (!getRefreshToken()) return
    let alive = true
    refreshTokens().then((r) => {
      if (!alive) return
      if (r) {
        setUser(r.user)
        setStatus('authenticated')
      } else dropSession()
    })
    return () => {
      alive = false
    }
  }, [dropSession])

  const login = useCallback(async (phone: string, password: string) => {
    const r = await apiLogin({ phone, password })
    queryClient.clear()
    setUser(r.user)
    setStatus('authenticated')
    return r.user
  }, [queryClient])

  const value = useMemo<AuthState>(() => ({ status, user, login, logout: dropSession }), [status, user, login, dropSession])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth outside AuthProvider')
  return ctx
}

/** The logged-in user. Only use under a RequireAuth route (throws otherwise). */
export function useUser(): UserView {
  const { user } = useAuth()
  if (!user) throw new Error('useUser without a logged-in user')
  return user
}

/** Where each role lands after login. */
export function homePathFor(role: Role): string | null {
  if (role === 'COUNTERMAN') return '/counter'
  if (role === 'OWNER' || role === 'MANAGER') return '/dashboard'
  return null
}

/**
 * Display info for the header and print views.
 * - operatorName: FAKE (no backend endpoint has the tenant name), see api/fake/tenant.ts.
 * - counterName: REAL from GET /api/v1/cash/position for a counterman (counterName field); falls back to the fake list.
 */
export function useSessionInfo() {
  const user = useUser()
  const { lang } = useI18n()
  const position = useQuery({
    queryKey: qk.cashPosition(),
    queryFn: () => getCashPosition(),
    enabled: user.role === 'COUNTERMAN' && !!user.counterId,
    staleTime: 60_000,
  })
  const fc = fakeCounter(user.counterId)
  const counterName =
    lang === 'bn' && fc ? fc.nameBn : (position.data?.counterName ?? (fc ? (lang === 'bn' ? fc.nameBn : fc.name) : null))
  return {
    user,
    operatorName: fakeOperatorName(user.tenantId, lang),
    operatorNameIsFake: true,
    counterId: user.counterId,
    counterName,
    /** route stop name of my counter (e.g. "Dhaka") for defaulting the boarding stop. FAKE (counter list). */
    counterStopName: fc?.stopName ?? null,
  }
}
