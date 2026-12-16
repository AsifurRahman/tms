import { useQuery } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { listRoutes, listSchedules, listStopNames, setupQk, type SetupRoute } from '../../../api/fake/setup'
import { common } from '../../../i18n/common'
import { useI18n } from '../../../i18n/I18nProvider'
import { useStrings } from '../../../i18n/strings'
import { useFormat } from '../../../i18n/useFormat'
import { to } from '../../../routes'
import { ActivePill, Button, ConfirmDialog, DataTable, SetupErrorText, SetupPage, SetupSection, type Column } from '../../setup-shared'
import { RouteEditor } from '../components/RouteEditor'
import { setupNetworkStrings } from '../strings'
import { hmm, routeName, stopName } from '../util'

/** /setup/routes?route=<id|new>: list of routes; selecting one (or "new") opens the editor below the list. */
export function SetupRoutesPage() {
  const s = useStrings(setupNetworkStrings)
  const c = useStrings(common)
  const f = useFormat()
  const { lang } = useI18n()
  const [params, setParams] = useSearchParams()
  const selected = params.get('route')

  const routes = useQuery({ queryKey: setupQk.routes(), queryFn: listRoutes })
  const schedules = useQuery({ queryKey: setupQk.schedules(), queryFn: listSchedules })
  const stopNames = useQuery({ queryKey: setupQk.stopNames(), queryFn: listStopNames })

  const [dirty, setDirty] = useState(false)
  const [pending, setPending] = useState<string | null | undefined>(undefined)

  const go = useCallback(
    (route: string | null) => {
      setDirty(false)
      setParams(route ? { route } : {}, { replace: false })
    },
    [setParams],
  )
  const select = (route: string | null) => {
    if (route === selected) return
    if (dirty) setPending(route)
    else go(route)
  }

  const current = selected && selected !== 'new' ? routes.data?.find((r) => r.id === selected) : undefined
  const scheduleCount = (id: string) => schedules.data?.filter((x) => x.routeId === id).length ?? 0

  const columns: Column<SetupRoute>[] = [
    {
      key: 'name',
      header: s.colRoute,
      render: (r) => (
        <span className={`font-medium ${r.id === selected ? 'text-emerald-800' : ''}`}>
          {r.id === selected && <span className="mr-1">▸</span>}
          {routeName(r, lang)}
        </span>
      ),
    },
    {
      key: 'path',
      header: s.colPath,
      render: (r) =>
        r.stops.length > 0 ? `${stopName(r.stops[0], lang)} → ${stopName(r.stops[r.stops.length - 1], lang)}` : '—',
    },
    { key: 'stops', header: s.colStops, align: 'right', render: (r) => s.stopCount(f.num(r.stops.length)) },
    {
      key: 'time',
      header: s.colTime,
      align: 'right',
      className: 'tabular-nums',
      render: (r) => f.digits(hmm(r.stops[r.stops.length - 1]?.minutesFromOrigin ?? 0)),
    },
    { key: 'active', header: s.colStatus, align: 'center', render: (r) => <ActivePill active={r.active} /> },
    {
      key: 'fares',
      header: '',
      align: 'right',
      render: (r) => (
        <Link
          to={to.setupFares(r.id)}
          onClick={(e) => e.stopPropagation()}
          className="text-sm text-emerald-700 hover:underline"
        >
          {s.editFares} →
        </Link>
      ),
    },
  ]

  return (
    <SetupPage
      title={s.routesTitle}
      description={s.routesDesc}
      actions={
        <Button onClick={() => select('new')} disabled={selected === 'new'}>
          + {s.newRoute}
        </Button>
      }
    >
      <SetupSection title={s.allRoutes}>
        {routes.isError ? (
          <div className="flex items-center gap-3">
            <SetupErrorText error={routes.error} className="flex-1" />
            <Button variant="secondary" onClick={() => routes.refetch()}>
              {c.retry}
            </Button>
          </div>
        ) : (
          <DataTable
            rows={routes.data}
            loading={routes.isLoading}
            columns={columns}
            rowKey={(r) => r.id}
            inactive={(r) => !r.active}
            onRowClick={(r) => select(r.id)}
            empty={s.noRoutes}
          />
        )}
      </SetupSection>

      {selected === 'new' && (
        <RouteEditor
          key="new"
          stopNames={stopNames.data ?? []}
          scheduleCount={0}
          onDirtyChange={setDirty}
          onSaved={(id) => go(id)}
          onClose={() => select(null)}
        />
      )}
      {current && (
        <RouteEditor
          key={current.id}
          route={current}
          stopNames={stopNames.data ?? []}
          scheduleCount={scheduleCount(current.id)}
          onDirtyChange={setDirty}
          onSaved={() => undefined}
          onClose={() => select(null)}
          onDeleted={() => go(null)}
        />
      )}
      {selected && selected !== 'new' && routes.data && !routes.isFetching && !current && (
        <SetupSection>
          <p className="text-slate-500">{c.notFoundPage}</p>
        </SetupSection>
      )}

      {pending !== undefined && (
        <ConfirmDialog
          title={s.discardConfirmTitle}
          body={s.discardConfirmBody}
          confirmLabel={s.discardConfirm}
          danger
          onCancel={() => setPending(undefined)}
          onConfirm={() => {
            const target = pending
            setPending(undefined)
            go(target)
          }}
        />
      )}
    </SetupPage>
  )
}
