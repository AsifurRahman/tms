import { NavLink, Outlet, useNavigate } from 'react-router'
import { useAuth, useSessionInfo } from '../auth/AuthProvider'
import { common } from '../i18n/common'
import { useI18n } from '../i18n/I18nProvider'
import { useStrings } from '../i18n/strings'
import { paths } from '../routes'
import { DemoBadge } from './DemoBadge'

/** Header (operator, user, counter, language, logout) + role nav + page outlet. Header is hidden when printing. */
export function AppShell() {
  const s = useStrings(common)
  const { lang, toggleLang, bnDigits, setBnDigits } = useI18n()
  const { logout } = useAuth()
  const info = useSessionInfo()
  const navigate = useNavigate()
  const isCounter = info.user.role === 'COUNTERMAN'

  const nav = isCounter
    ? [
        { to: paths.counter, label: s.navTrips, end: true },
        { to: paths.tickets, label: s.navTickets, end: false },
        { to: paths.cash, label: s.navCash, end: false },
      ]
    : [
        { to: paths.dashboard, label: s.navDashboard, end: false },
        { to: paths.setup, label: s.navSetup, end: false },
      ]

  return (
    <div className="min-h-screen">
      <header className="no-print sticky top-0 z-20 bg-emerald-800 text-white shadow">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2">
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-bold">{info.operatorName}</span>
            <DemoBadge className="!bg-emerald-50" />
          </div>
          <nav className="flex gap-1">
            {nav.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  `rounded px-3 py-1 text-sm ${isActive ? 'bg-white/20 font-semibold' : 'hover:bg-white/10'}`
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex flex-wrap items-center gap-3 text-sm">
            <span>
              {info.user.name} <span className="opacity-70">({s[`role_${info.user.role}`]})</span>
              {info.counterName && (
                <>
                  {' · '}
                  <span className="opacity-90">
                    {s.counter}: {info.counterName}
                  </span>
                </>
              )}
            </span>
            {lang === 'bn' && (
              <label className="flex cursor-pointer items-center gap-1 opacity-90">
                <input type="checkbox" checked={bnDigits} onChange={(e) => setBnDigits(e.target.checked)} />
                {s.bnDigits}
              </label>
            )}
            <button onClick={toggleLang} className="rounded border border-white/40 px-2 py-0.5 hover:bg-white/10">
              {s.langToggle}
            </button>
            <button
              onClick={() => {
                logout()
                navigate(paths.login, { replace: true })
              }}
              className="rounded bg-white/15 px-2 py-0.5 hover:bg-white/25"
            >
              {s.logout}
            </button>
          </div>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
    </div>
  )
}
