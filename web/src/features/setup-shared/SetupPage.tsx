import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { DemoBadge } from '../../components/DemoBadge'
import { useStrings } from '../../i18n/strings'
import { to } from '../../routes'
import { useCanEditSetup } from './hooks'
import { setupSharedStrings } from './strings'

/** The "not saved to the server" banner every setup screen shows. */
export function SetupDemoBanner() {
  const s = useStrings(setupSharedStrings)
  return (
    <div className="no-print rounded-lg border border-dashed border-amber-400 bg-amber-50 px-4 py-2 text-sm text-amber-900">
      <span className="font-semibold">{s.banner}</span>
      <DemoBadge />
      <span className="ml-2 text-amber-800/80">{s.bannerHint}</span>
    </div>
  )
}

/**
 * Layout of every setup screen: breadcrumb back to /setup, title (+ optional description and actions), demo banner, body.
 * Usage: <SetupPage title={s.title} description={s.desc} actions={<Button onClick={add}>{k.add}</Button>}>...</SetupPage>
 * Pass `root` only on the /setup overview itself (no breadcrumb).
 */
export function SetupPage({
  title,
  description,
  actions,
  root = false,
  children,
}: {
  title: string
  description?: string
  actions?: ReactNode
  root?: boolean
  children: ReactNode
}) {
  const s = useStrings(setupSharedStrings)
  const canEdit = useCanEditSetup()
  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4">
      {!root && (
        <nav className="text-sm text-slate-500">
          <Link to={to.setup()} className="text-emerald-700 hover:underline">
            ← {s.breadcrumb}
          </Link>
          <span className="mx-1">/</span>
          <span>{title}</span>
        </nav>
      )}
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold">{title}</h1>
          {description && <p className="mt-1 text-slate-600">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      <SetupDemoBanner />
      {!canEdit && (
        <div className="rounded-lg border border-sky-300 bg-sky-50 px-4 py-2 text-sm text-sky-900">{s.viewOnly}</div>
      )}
      {children}
    </div>
  )
}

/** White card section inside a setup page. */
export function SetupSection({ title, actions, children }: { title?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-lg bg-white p-4 shadow">
      {(title || actions) && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {title && <h2 className="flex-1 text-lg font-semibold">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  )
}
