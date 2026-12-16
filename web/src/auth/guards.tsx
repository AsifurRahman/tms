import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import type { Role } from '../api/types'
import { common } from '../i18n/common'
import { useStrings } from '../i18n/strings'
import { homePathFor, useAuth } from './AuthProvider'

function FullPageText({ text }: { text: string }) {
  return <div className="flex min-h-screen items-center justify-center text-slate-500">{text}</div>
}

/** Renders children only for a logged-in user with one of `roles` (any role if omitted). */
export function RequireAuth({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { status, user } = useAuth()
  const s = useStrings(common)
  const location = useLocation()
  if (status === 'loading') return <FullPageText text={s.loading} />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  if (roles && !roles.includes(user.role)) {
    const home = homePathFor(user.role)
    return home ? <Navigate to={home} replace /> : <FullPageText text={s.noAccess} />
  }
  return <>{children}</>
}

/** "/" -> role home. */
export function RoleRedirect() {
  const { status, user } = useAuth()
  const s = useStrings(common)
  if (status === 'loading') return <FullPageText text={s.loading} />
  if (!user) return <Navigate to="/login" replace />
  const home = homePathFor(user.role)
  return home ? <Navigate to={home} replace /> : <FullPageText text={s.noAccess} />
}
