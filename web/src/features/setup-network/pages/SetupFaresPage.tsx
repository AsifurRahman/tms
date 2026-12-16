import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { listFares, listRoutes, setupQk } from '../../../api/fake/setup'
import type { BusType } from '../../../api/types'
import { common } from '../../../i18n/common'
import { useI18n } from '../../../i18n/I18nProvider'
import { useStrings } from '../../../i18n/strings'
import { useFormat } from '../../../i18n/useFormat'
import { to } from '../../../routes'
import { Button, ConfirmDialog, SelectField, SetupErrorText, SetupPage, SetupSection, setupSharedStrings } from '../../setup-shared'
import { FareMatrix } from '../components/FareMatrix'
import { setupNetworkStrings } from '../strings'
import { BUS_TYPES, routeName } from '../util'

/** /setup/fares?route=&type=: route picker, coach-type tabs and the editable fare matrix. */
export function SetupFaresPage() {
  const s = useStrings(setupNetworkStrings)
  const k = useStrings(setupSharedStrings)
  const c = useStrings(common)
  const f = useFormat()
  const { lang } = useI18n()
  const [params, setParams] = useSearchParams()

  const routes = useQuery({ queryKey: setupQk.routes(), queryFn: listRoutes })
  const routeId = params.get('route') ?? routes.data?.find((r) => r.active)?.id ?? routes.data?.[0]?.id ?? null
  const typeParam = params.get('type') as BusType | null
  const busType: BusType = typeParam && BUS_TYPES.includes(typeParam) ? typeParam : 'NON_AC'
  const route = routes.data?.find((r) => r.id === routeId)

  const fares = useQuery({
    queryKey: setupQk.fares(routeId ?? '-'),
    queryFn: () => listFares(routeId!),
    enabled: !!routeId,
  })

  const [dirty, setDirty] = useState(false)
  const [pending, setPending] = useState<{ route: string; type: BusType } | null>(null)

  const go = (r: string, t: BusType) => {
    setDirty(false)
    setParams({ route: r, type: t })
  }
  const select = (r: string, t: BusType) => {
    if (r === routeId && t === busType) return
    if (dirty) setPending({ route: r, type: t })
    else go(r, t)
  }

  const countFor = (t: BusType) => fares.data?.filter((x) => x.busType === t).length

  return (
    <SetupPage title={s.faresTitle} description={s.faresDesc}>
      {routes.isError && <SetupErrorText error={routes.error} />}
      {routes.isLoading && <p className="text-slate-500">{c.loading}</p>}
      {routes.data && routes.data.length === 0 && (
        <SetupSection>
          <p className="text-slate-600">{s.noRoutesForFares}</p>
          <Link to={to.setupRoutes('new')} className="mt-2 inline-block text-emerald-700 hover:underline">
            {s.goRoutes} →
          </Link>
        </SetupSection>
      )}

      {routes.data && routes.data.length > 0 && (
        <SetupSection>
          <div className="flex flex-wrap items-end gap-4">
            <SelectField
              className="min-w-64 flex-1"
              label={s.pickRoute}
              value={routeId ?? ''}
              onChange={(v) => select(v, busType)}
              options={routes.data.map((r) => ({
                value: r.id,
                label: `${routeName(r, lang)} · ${r.stops.length} ${s.stopsWord}${r.active ? '' : ` ${s.inactiveTag}`}`,
              }))}
            />
            <div>
              <span className="text-sm text-slate-700">{s.coachType}</span>
              <div role="tablist" className="mt-1 flex rounded-lg border border-slate-300 bg-slate-50 p-0.5">
                {BUS_TYPES.map((t) => {
                  const n = countFor(t)
                  return (
                    <button
                      key={t}
                      role="tab"
                      type="button"
                      aria-selected={t === busType}
                      onClick={() => routeId && select(routeId, t)}
                      className={`rounded-md px-4 py-1.5 text-sm font-medium ${
                        t === busType ? 'bg-white text-emerald-800 shadow' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {k[`busType_${t}`]}
                      {n !== undefined && (
                        <span className={`ml-1.5 rounded px-1.5 text-xs ${n ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-500'}`}>
                          {f.num(n)}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
            {route && (
              <Link to={to.setupRoutes(route.id)} className="pb-2 text-sm text-emerald-700 hover:underline">
                {s.editStops} →
              </Link>
            )}
          </div>
          <p className="mt-2 text-xs text-slate-500">{s.typesNote}</p>
        </SetupSection>
      )}

      {route && fares.isError && (
        <div className="flex items-center gap-3">
          <SetupErrorText error={fares.error} className="flex-1" />
          <Button variant="secondary" onClick={() => fares.refetch()}>
            {c.retry}
          </Button>
        </div>
      )}
      {route && fares.isLoading && <p className="text-slate-500">{c.loading}</p>}
      {route && fares.data && (
        <FareMatrix key={`${route.id}|${busType}`} route={route} busType={busType} fares={fares.data} onDirtyChange={setDirty} />
      )}

      {pending && (
        <ConfirmDialog
          title={s.leaveConfirmTitle}
          body={s.leaveConfirmBody}
          confirmLabel={s.discardConfirm}
          danger
          onCancel={() => setPending(null)}
          onConfirm={() => {
            const p = pending
            setPending(null)
            go(p.route, p.type)
          }}
        />
      )}
    </SetupPage>
  )
}
