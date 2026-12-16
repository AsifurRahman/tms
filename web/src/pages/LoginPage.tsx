import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { homePathFor, useAuth } from '../auth/AuthProvider'
import { ErrorText } from '../components/ErrorText'
import { common } from '../i18n/common'
import { useI18n } from '../i18n/I18nProvider'
import { useStrings } from '../i18n/strings'

export function LoginPage() {
  const s = useStrings(common)
  const { toggleLang } = useI18n()
  const { login, user, status } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)

  if (status === 'authenticated' && user) return <Navigate to={homePathFor(user.role) ?? '/'} replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const u = await login(phone.trim(), password)
      const from = (location.state as { from?: string } | null)?.from
      const home = homePathFor(u.role) ?? '/'
      navigate(from && from.startsWith(home) ? from : home, { replace: true })
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-emerald-800 to-emerald-950 p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-emerald-800">{s.appName}</h1>
          <button type="button" onClick={toggleLang} className="rounded border px-2 py-0.5 text-sm text-slate-600">
            {s.langToggle}
          </button>
        </div>
        <label className="block">
          <span className="text-sm text-slate-600">{s.phone}</span>
          <input
            autoFocus
            inputMode="tel"
            autoComplete="username"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="017XXXXXXXX"
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2 text-lg focus:border-emerald-600 focus:outline-none"
          />
        </label>
        <label className="block">
          <span className="text-sm text-slate-600">{s.password}</span>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2 text-lg focus:border-emerald-600 focus:outline-none"
          />
        </label>
        <ErrorText error={error} />
        <button
          type="submit"
          disabled={busy || !phone || !password}
          className="w-full rounded bg-emerald-700 py-2.5 text-lg font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
        >
          {busy ? s.loggingIn : s.login}
        </button>
      </form>
    </div>
  )
}
