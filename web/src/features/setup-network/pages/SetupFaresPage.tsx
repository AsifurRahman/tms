import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { COACH_TYPES, listFarePeriods, listFares, listRoutes, setupQk, type CoachType } from '../../../api/fake/setup'
import { common } from '../../../i18n/common'
import { useI18n } from '../../../i18n/I18nProvider'
import { useStrings } from '../../../i18n/strings'
import { useFormat } from '../../../i18n/useFormat'
import { to } from '../../../routes'
import { Button, ConfirmDialog, SelectField, SetupErrorText, SetupPage, SetupSection, setupSharedStrings } from '../../setup-shared'
import { FareChecker } from '../components/FareChecker'
import { FareMatrix } from '../components/FareMatrix'
import { FarePeriodsPanel } from '../components/FarePeriodsPanel'
import { networkExtraStrings } from '../extraStrings'
import { setupNetworkStrings } from '../strings'
import { routeName } from '../util'

/** /setup/fares?route=&type=: route picker, coach-type tabs and the editable fare matrix. */
export function SetupFaresPage() {
  const s = useStrings(setupNetworkStrings)
  const x = useStrings(networkExtraStrings)
  const k = useStrings(setupSharedStrings)
  const c = useStrings(common)
  const f = useFormat()
  const { lang } = useI18n()
  const [params, setParams] = useSearchParams()

  const routes = useQuery({ queryKey: setupQk.routes(), queryFn: listRoutes })
  const routeId = params.get('route') ?? routes.data?.find((r) => r.active)?.id ?? routes.data?.[0]?.id ?? null
  const typeParam = params.get('type') as CoachType | null
  const busType: CoachType = typeParam && COACH_TYPES.includes(typeParam) ? typeParam : 'NON_AC'
  const periods = useQuery({ queryKey: setupQk.farePeriods(), queryFn: listFarePeriods })
  const periodParam = params.get('period')
  const period = periods.data?.find((p) => p.id === periodParam) ?? null
  const periodId = period?.id ?? null
  const route = routes.data?.find((r) => r.id === routeId)

  const fares = useQuery({
    queryKey: setupQk.fares(routeId ?? '-'),
    queryFn: () => listFares(routeId!),
    enabled: !!routeId,
  })

  const [dirty, setDirty] = useState(false)
  const [pending, setPending] = useState<{ route: string; type: CoachType; period: string | null } | null>(null)

  const go = (r: string, t: CoachType, p: string | null) => {
    setDirty(false)
    setParams(p ? { route: r, type: t, period: p } : { route: r, type: t })
  }
  const select = (r: string, t: CoachType, p: string | null = periodId) => {
    if (r === routeId && t === busType && p === periodId) return
    if (dirty) setPending({ route: r, type: t, period: p })
    else go(r, t, p)
  }

  const countFor = (t: CoachType) => fares.data?.filter((y) => y.busType === t && (y.periodId ?? null) === periodId).length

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
              onChange={(v) => select(v, busType, periodId)}
              options={routes.data.map((r) => ({
                value: r.id,
                label: `${routeName(r, lang)} · ${r.stops.length} ${s.stopsWord}${r.active ? '' : ` ${s.inactiveTag}`}`,
              }))}
            />
            <SelectField
              className="min-w-56"
              label={x.fareTable}
              value={periodId ?? ''}
              onChange={(v) => routeId && select(routeId, busType, v || null)}
              options={[
                { value: '', label: x.normalFares },
                ...(periods.data ?? []).map((p) => ({
                  value: p.id,
                  label: x.periodOption(lang === 'bn' ? p.nameBn : p.name, f.digits(p.from), f.digits(p.to)) + (p.active ? '' : ` ${x.periodInactive}`),
                })),
              ]}
            />
            <div>
              <span className="text-sm text-slate-700">{s.coachType}</span>
              <div role="tablist" className="mt-1 flex flex-wrap rounded-lg border border-slate-300 bg-slate-50 p-0.5">
                {COACH_TYPES.map((t) => {
                  const n = countFor(t)
                  return (
                    <button
                      key={t}
                      role="tab"
                      type="button"
                      aria-selected={t === busType}
                      onClick={() => routeId && select(routeId, t, periodId)}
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
          <p className="mt-2 text-xs text-slate-500">{x.allTypesNote}</p>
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
        <FareMatrix
          key={`${route.id}|${busType}|${periodId ?? ''}`}
          route={route}
          busType={busType}
          period={period}
          fares={fares.data}
          onDirtyChange={setDirty}
        />
      )}
      {route && fares.data && <FareChecker key={`${route.id}|${busType}`} route={route} coachType={busType} />}
      {periods.data && (
        <FarePeriodsPanel periods={periods.data} selectedId={periodId} onOpenFares={(id) => routeId && select(routeId, busType, id)} />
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
            go(p.route, p.type, p.period)
          }}
        />
      )}
    </SetupPage>
  )
}
