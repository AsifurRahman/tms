import { useQuery } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { findReturnRoute, listRoutes, listSchedules, listStops, setupQk, type SetupRoute } from '../../../api/fake/setup'
import { common } from '../../../i18n/common'
import { useI18n } from '../../../i18n/I18nProvider'
import { useStrings } from '../../../i18n/strings'
import { useFormat } from '../../../i18n/useFormat'
import { to } from '../../../routes'
import {
  ActivePill,
  Button,
  ConfirmDialog,
  DataTable,
  SetupErrorText,
  SetupPage,
  SetupSection,
  useCanEditSetup,
  type Column,
} from '../../setup-shared'
import { networkExtraStrings } from '../extraStrings'
import { RouteEditor } from '../components/RouteEditor'
import { ReturnRouteDialog } from '../components/ReturnRouteDialog'
import { StopsPanel } from '../components/StopsPanel'
import { setupNetworkStrings } from '../strings'
import { hmm, routeName, stopName } from '../util'

/** /setup/routes?route=<id|new>: list of routes; selecting one (or "new") opens the editor below the list. */
export function SetupRoutesPage() {
  const s = useStrings(setupNetworkStrings)
  const x = useStrings(networkExtraStrings)
  const canEdit = useCanEditSetup()
  const c = useStrings(common)
  const f = useFormat()
  const { lang } = useI18n()
  const [params, setParams] = useSearchParams()
  const selected = params.get('route')
  const tab = params.get('tab') === 'stops' ? 'stops' : 'routes'
  const [offer, setOffer] = useState<{ route: SetupRoute; justCreated: boolean } | null>(null)
  const [flash, setFlash] = useState<string | null>(null)

  const routes = useQuery({ queryKey: setupQk.routes(), queryFn: listRoutes })
  const schedules = useQuery({ queryKey: setupQk.schedules(), queryFn: listSchedules })
  const stops = useQuery({ queryKey: setupQk.stops(), queryFn: listStops })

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
          {r.returnOfRouteId && <span className="ml-2 rounded bg-sky-100 px-1.5 py-0.5 text-xs font-normal text-sky-800">⇄ {x.returnTag}</span>}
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
        tab === 'routes' && canEdit ? (
          <Button onClick={() => select('new')} disabled={selected === 'new'}>
            + {s.newRoute}
          </Button>
        ) : undefined
      }
    >
      <div role="tablist" className="flex w-fit rounded-lg border border-slate-300 bg-slate-50 p-0.5">
        {(['routes', 'stops'] as const).map((t) => (
          <button
            key={t}
            role="tab"
            type="button"
            aria-selected={t === tab}
            onClick={() => (t === tab ? undefined : dirty ? setPending(t === 'stops' ? '__stops' : null) : setParams(t === 'stops' ? { tab: 'stops' } : {}))}
            className={`rounded-md px-4 py-1.5 text-sm font-medium ${t === tab ? 'bg-white text-emerald-800 shadow' : 'text-slate-600 hover:text-slate-900'}`}
          >
            {t === 'routes' ? x.tabRoutes : x.tabStops}
          </button>
        ))}
      </div>

      {tab === 'stops' && <StopsPanel />}

      {flash && tab === 'routes' && <p className="rounded bg-emerald-50 px-3 py-2 text-sm text-emerald-800">✓ {flash}</p>}

      {tab === 'routes' && (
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
      )}

      {tab === 'routes' && selected === 'new' && (
        <RouteEditor
          key="new"
          stops={stops.data ?? []}
          hasReturn={false}
          scheduleCount={0}
          onDirtyChange={setDirty}
          onSaved={(saved) => {
            setFlash(null)
            setOffer({ route: saved, justCreated: true })
            go(saved.id)
          }}
          onOfferReturn={() => undefined}
          onClose={() => select(null)}
        />
      )}
      {tab === 'routes' && current && (
        <RouteEditor
          key={current.id}
          route={current}
          stops={stops.data ?? []}
          hasReturn={!!routes.data && !!findReturnRoute(routes.data, current.id)}
          scheduleCount={scheduleCount(current.id)}
          onDirtyChange={setDirty}
          onSaved={() => setFlash(null)}
          onOfferReturn={(r) => setOffer({ route: r, justCreated: false })}
          onClose={() => select(null)}
          onDeleted={() => go(null)}
        />
      )}
      {tab === 'routes' && selected && selected !== 'new' && routes.data && !routes.isFetching && !current && (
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
            if (target === '__stops') {
              setDirty(false)
              setParams({ tab: 'stops' })
            } else go(target)
          }}
        />
      )}
      {offer && (
        <ReturnRouteDialog
          route={offer.route}
          isJustCreated={offer.justCreated}
          onClose={() => setOffer(null)}
          onCreated={(created) => {
            setOffer(null)
            setFlash(x.returnCreated)
            go(created.id)
          }}
        />
      )}
    </SetupPage>
  )
}
