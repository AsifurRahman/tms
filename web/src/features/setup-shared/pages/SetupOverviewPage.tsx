import { useQuery } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { getOperator, getSetupSummary, resetSetupDemoData, setupQk } from '../../../api/fake/setup'
import { useI18n } from '../../../i18n/I18nProvider'
import { useStrings } from '../../../i18n/strings'
import { useFormat } from '../../../i18n/useFormat'
import { to } from '../../../routes'
import { ConfirmDialog } from '../dialogs'
import { Button } from '../fields'
import { useSetupMutation } from '../hooks'
import { useCanEditSetup } from '../hooks'
import { SetupPage } from '../SetupPage'
import { setupSharedStrings } from '../strings'
import { overviewStrings } from './overviewStrings'

/** Simple 24px stroke icons (no icon library in the prototype). */
const ICONS: Record<string, ReactNode> = {
  routes: <path d="M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm12-10a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM6 15V9a4 4 0 0 1 4-4h6M18 9v6a4 4 0 0 1-4 4H8" />,
  fares: <path d="M4 7h16v10H4zM8 12h.01M16 12h.01M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z" />,
  buses: <path d="M5 17V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v11M5 12h14M5 17h14M7 20v-3m10 3v-3M8 15h.01M16 15h.01" />,
  layouts: <path d="M5 4h4v4H5zm10 0h4v4h-4zM5 10h4v4H5zm10 0h4v4h-4zM5 16h4v4H5zm10 0h4v4h-4z" />,
  schedule: <path d="M4 6h16v14H4zM4 10h16M8 3v4m8-4v4M12 13v3l2 1" />,
  operator: <path d="M4 20V8l8-4 8 4v12M9 20v-6h6v6M4 20h16" />,
  counters: <path d="M3 10h18M5 10v10m14-10v10M3 20h18M6 10l2-6h8l2 6M10 14h4" />,
  staff: <path d="M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm-6 9a6 6 0 0 1 12 0M17 11a3 3 0 1 0-1-5.8M21 20a6 6 0 0 0-4-5.6" />,
  policy: <path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6l8-3Zm-3 9 2 2 4-4" />,
}

function Icon({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
      {ICONS[name]}
    </svg>
  )
}

function Card({ href, icon, title, desc, count }: { href: string; icon: string; title: string; desc: string; count?: string }) {
  return (
    <Link
      to={href}
      className="group flex gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm transition hover:border-emerald-500 hover:shadow"
    >
      <span className="mt-0.5 shrink-0 rounded-lg bg-emerald-50 p-2 text-emerald-700 group-hover:bg-emerald-100">
        <Icon name={icon} />
      </span>
      <span className="min-w-0">
        <span className="block font-semibold text-slate-900">{title}</span>
        <span className="mt-0.5 block text-sm text-slate-600">{desc}</span>
        {count && <span className="mt-2 inline-block rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">{count}</span>}
      </span>
    </Link>
  )
}

/** /setup: one card per setup section with a count from the fake store, plus "reset demo data". */
export function SetupOverviewPage() {
  const s = useStrings(setupSharedStrings)
  const o = useStrings(overviewStrings)
  const canEdit = useCanEditSetup()
  const f = useFormat()
  const { lang } = useI18n()
  const summary = useQuery({ queryKey: setupQk.summary(), queryFn: getSetupSummary })
  const operator = useQuery({ queryKey: setupQk.operator(), queryFn: getOperator })
  const reset = useSetupMutation(() => resetSetupDemoData())
  const [confirmReset, setConfirmReset] = useState(false)
  const [resetDone, setResetDone] = useState(false)

  const n = summary.data
  const count = (fn: (x: string) => string, v: number | undefined) => (v === undefined ? undefined : fn(f.num(v)))
  const op = operator.data
  const join = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ') || undefined

  const groups: { title: string; cards: Parameters<typeof Card>[0][] }[] = [
    {
      title: s.groupOrg,
      cards: [
        {
          href: to.setupOperator(),
          icon: 'operator',
          title: s.secOperator,
          desc: s.secOperatorDesc,
          count: op ? `${lang === 'bn' ? op.nameBn : op.name} · ${s.operatorPrefix(op.ticketPrefix)}` : undefined,
        },
        { href: to.setupCounters(), icon: 'counters', title: s.secCounters, desc: s.secCountersDesc, count: count(s.countCounters, n?.counters) },
        { href: to.setupStaff(), icon: 'staff', title: s.secStaff, desc: s.secStaffDesc, count: join(count(s.countUsers, n?.users), count(o.countCrew, n?.crew)) },
        { href: `${to.setupStaff()}?tab=crew`, icon: 'staff', title: o.secCrew, desc: o.secCrewDesc, count: count(o.countCrew, n?.crew) },
        { href: to.setupPolicy(), icon: 'policy', title: s.secPolicy, desc: s.secPolicyDesc, count: count(s.countBands, n?.refundBands) },
      ],
    },
    {
      title: s.groupNetwork,
      cards: [
        { href: to.setupRoutes(), icon: 'routes', title: s.secRoutes, desc: s.secRoutesDesc, count: join(count(s.countRoutes, n?.routes), count(o.countStops, n?.stops)) },
        { href: to.setupFares(), icon: 'fares', title: s.secFares, desc: s.secFaresDesc, count: join(count(s.countFares, n?.fares), count(o.countPeriods, n?.farePeriods)) },
      ],
    },
    {
      title: s.groupFleet,
      cards: [
        { href: to.setupLayouts(), icon: 'layouts', title: s.secLayouts, desc: s.secLayoutsDesc, count: count(s.countLayouts, n?.layouts) },
        { href: to.setupBuses(), icon: 'buses', title: s.secBuses, desc: s.secBusesDesc, count: count(s.countBuses, n?.buses) },
        { href: to.setupSchedule(), icon: 'schedule', title: s.secSchedule, desc: s.secScheduleDesc, count: count(s.countSchedules, n?.schedules) },
      ],
    },
  ]

  return (
    <SetupPage
      root
      title={s.title}
      description={s.subtitle}
      actions={
        <>
          {resetDone && <span className="text-sm text-emerald-700">{s.resetDone}</span>}
          {canEdit && (
            <Button variant="secondary" size="sm" onClick={() => setConfirmReset(true)}>
              {s.resetDemo}
            </Button>
          )}
        </>
      }
    >
      {groups.map((g) => (
        <section key={g.title}>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">{g.title}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {g.cards.map((c) => (
              <Card key={c.href} {...c} />
            ))}
          </div>
        </section>
      ))}
      {confirmReset && (
        <ConfirmDialog
          title={s.resetConfirmTitle}
          body={s.resetConfirmBody}
          confirmLabel={s.resetDemo}
          danger
          busy={reset.isPending}
          onCancel={() => setConfirmReset(false)}
          onConfirm={() =>
            reset.mutate(undefined, {
              onSuccess: () => {
                setConfirmReset(false)
                setResetDone(true)
              },
            })
          }
        />
      )}
    </SetupPage>
  )
}
