import { useState } from 'react'
import { getClosingNotes, type FakeSms } from '../../../api/fake/dashboard'
import type { FakeCounter } from '../../../api/fake'
import type { Poisha, TripDetail, TripSummary } from '../../../api/types'
import { DemoBadge } from '../../../components/DemoBadge'
import { useI18n } from '../../../i18n/I18nProvider'
import { useStrings } from '../../../i18n/strings'
import { useErrorMessage, useFormat } from '../../../i18n/useFormat'
import { dashboardStrings } from '../strings'
import type { DashboardData } from '../useDashboardData'
import { Bar, Card, Flash, occupancyColor } from './ui'

export function useCounterName() {
  const { lang } = useI18n()
  const s = useStrings(dashboardStrings)
  return (name: string | null, counter?: FakeCounter) =>
    counter ? (lang === 'bn' ? counter.nameBn : counter.name) : (name ?? s.noCounter)
}

// ---------------------------------------------------------------- totals

function Kpi({ label, value, flashKey, sub, tone = 'text-slate-900', hint }: {
  label: string
  value: string
  flashKey: unknown
  sub?: string
  tone?: string
  hint?: string
}) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70" title={hint}>
      <div className="text-xs font-medium tracking-wide text-slate-500 sm:text-sm">{label}</div>
      <div className={`mt-1 text-2xl font-bold tabular-nums sm:text-3xl ${tone}`}>
        <Flash value={flashKey}>{value}</Flash>
      </div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </div>
  )
}

export function TotalsSection({ data, isToday }: { data: DashboardData; isToday: boolean }) {
  const s = useStrings(dashboardStrings)
  const f = useFormat()
  const t = data.totals
  const occ = t.seatsTotal ? t.seatsSold / t.seatsTotal : 0
  const refunds = t.refundsPoisha ?? 0
  const net = t.netPoisha
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      {/* hero: gross sales */}
      <div className="col-span-2 rounded-2xl bg-gradient-to-br from-emerald-700 to-emerald-900 p-5 text-white shadow-md lg:col-span-2">
        <div className="text-sm opacity-80">{isToday ? s.gross : s.grossYesterday}</div>
        <div className="mt-1 text-4xl font-bold tabular-nums sm:text-5xl">
          <Flash value={t.grossPoisha} className="px-1 -mx-1">
            {f.taka(t.grossPoisha)}
          </Flash>
        </div>
        <div className="mt-3 flex items-end justify-between gap-3 text-sm">
          <div>
            <div className="opacity-75">{isToday ? s.ticketsSold : s.ticketsSoldYesterday}</div>
            <div className="text-2xl font-semibold tabular-nums">
              <Flash value={t.ticketsSold}>{f.num(t.ticketsSold)}</Flash>
            </div>
          </div>
          <div className="text-right opacity-75">{s.tripsCount(f.num(t.tripCount))}</div>
        </div>
        <div className="mt-3 border-t border-white/20 pt-2 text-xs leading-5 opacity-80">{s.grossHint}</div>
      </div>
      <Kpi
        label={s.refunds}
        value={t.refundsPoisha === null ? '—' : f.taka(refunds)}
        flashKey={refunds}
        tone={refunds > 0 ? 'text-rose-700' : 'text-slate-900'}
        sub={isToday ? s.refundCount(f.num(t.refundCount)) : s.noRefundsYesterday}
        hint={s.refundsHint}
      />
      <Kpi label={s.net} value={f.taka(net)} flashKey={net} tone="text-emerald-800" sub={s.netSub} hint={s.netHint} />
      <div className="col-span-2 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 lg:col-span-1">
        <div className="text-xs font-medium text-slate-500 sm:text-sm">{s.occupancy}</div>
        <div className="mt-1 text-2xl font-bold tabular-nums sm:text-3xl">
          <Flash value={t.seatsSold}>{f.percent(occ * 100)}</Flash>
        </div>
        <Bar fraction={occ} color={occupancyColor(occ)} className="mt-2 h-2.5" />
        <div className="mt-1 text-xs text-slate-500">{s.seatsOf(f.num(t.seatsSold), f.num(t.seatsTotal))}</div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- sales by counter

export function CounterSalesSection({ data }: { data: DashboardData }) {
  const s = useStrings(dashboardStrings)
  const f = useFormat()
  const name = useCounterName()
  const max = Math.max(1, ...data.counterSales.map((c) => c.farePoisha))
  return (
    <Card title={s.byCounter} right={<span className="text-xs text-slate-500">{s.byCounterHint}</span>}>
      {data.counterSales.length === 0 && <p className="text-sm text-slate-500">{s.noSales}</p>}
      <ul className="space-y-4">
        {data.counterSales.map((c) => (
          <li key={c.name ?? '-'}>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <span className="font-medium text-slate-800">{name(c.name, c.counter)}</span>
              <span className="text-right tabular-nums">
                <Flash value={c.farePoisha} className="font-semibold">
                  {f.taka(c.farePoisha)}
                </Flash>
              </span>
            </div>
            <Bar fraction={c.farePoisha / max} color="bg-emerald-600" className="h-3" />
          </li>
        ))}
      </ul>
    </Card>
  )
}

// ---------------------------------------------------------------- trips

export function tripStatusLabel(t: TripSummary, s: typeof dashboardStrings.bn): { label: string; cls: string } {
  if (t.status === 'CANCELLED') return { label: s.status_CANCELLED, cls: 'bg-rose-50 text-rose-700 ring-rose-200' }
  if (t.status === 'DEPARTED') return { label: s.status_DEPARTED, cls: 'bg-slate-100 text-slate-600 ring-slate-200' }
  if (new Date(t.departsAt).getTime() < Date.now())
    return { label: s.status_LEFT, cls: 'bg-slate-100 text-slate-600 ring-slate-200' }
  return { label: s.status_SCHEDULED, cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' }
}

export function TripsSection({ data, isToday, onOpen }: { data: DashboardData; isToday: boolean; onOpen: (id: string) => void }) {
  const s = useStrings(dashboardStrings)
  const f = useFormat()
  const { lang } = useI18n()
  return (
    <Card title={isToday ? s.trips : s.tripsYesterday}>
      {data.trips.length === 0 && <p className="text-sm text-slate-500">{s.noTrips}</p>}
      <ul className="-mx-2 divide-y divide-slate-100">
        {data.trips.map((t) => {
          const occ = t.seatsTotal ? t.seatsSold / t.seatsTotal : 0
          const st = tripStatusLabel(t, s)
          const sheet = data.sheetById[t.id]
          return (
            <li key={t.id}>
              <button
                onClick={() => onOpen(t.id)}
                className="grid w-full grid-cols-[5.5rem_1fr] items-center gap-x-3 gap-y-1 rounded-xl px-2 py-3 text-left hover:bg-slate-50 focus:bg-slate-50 focus:outline-none sm:grid-cols-[6.5rem_1fr_12rem]"
              >
                <div className="row-span-2 whitespace-nowrap text-base font-bold tabular-nums text-slate-800 sm:row-span-1 sm:text-lg">{f.time(t.departsAt)}</div>
                <div className="min-w-0">
                  <div className="truncate font-medium text-slate-800">{routeLabel(t.routeName, data.detailById[t.id], lang)}</div>
                  <div className="truncate text-xs text-slate-500">
                    {f.digits(t.busRegistrationNo)} · {t.busType === 'AC' ? s.ac : s.nonAc}
                    {sheet && <> · {f.taka(sheet.totalFarePoisha)}</>}
                  </div>
                </div>
                <div className="col-start-2 sm:col-start-3">
                  <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                    <span className={`rounded-full px-2 py-0.5 ring-1 ${st.cls}`}>{st.label}</span>
                    <span className="tabular-nums text-slate-600">
                      <Flash value={t.seatsSold} className="font-semibold text-slate-800">
                        {s.seatsSold(f.num(t.seatsSold), f.num(t.seatsTotal))}
                      </Flash>{' '}
                      · {f.percent(occ * 100)}
                    </span>
                  </div>
                  <Bar fraction={occ} color={occupancyColor(occ)} />
                </div>
              </button>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

// ---------------------------------------------------------------- cash

function Diff({ poisha, tolerance }: { poisha: Poisha; tolerance: number }) {
  const s = useStrings(dashboardStrings)
  const f = useFormat()
  if (poisha === 0) return <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">✓ {s.ok}</span>
  const short = poisha < 0
  const red = poisha < -tolerance
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-semibold ring-1 tabular-nums ${red ? 'bg-rose-100 text-rose-800 ring-rose-300' : short ? 'bg-slate-100 text-slate-700 ring-slate-300' : 'bg-amber-50 text-amber-800 ring-amber-200'}`}
    >
      {f.taka(Math.abs(poisha))} {short ? s.short : s.over}
    </span>
  )
}

export function CashSection({ data, isToday }: { data: DashboardData; isToday: boolean }) {
  const s = useStrings(dashboardStrings)
  const f = useFormat()
  const err = useErrorMessage()
  const { lang } = useI18n()
  const tol = data.tolerancePoisha
  const notes = getClosingNotes()
  return (
    <Card
      title={s.cash}
      right={
        data.mismatchCount > 0 ? (
          <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-xs font-semibold text-white">
            {s.mismatches(f.num(data.mismatchCount))}
          </span>
        ) : (
          <span className="text-xs text-emerald-700">{s.allMatched}</span>
        )
      }
    >
      <div className="space-y-4">
        {data.cash.map((c) => {
          const p = c.position
          const neverClosed = p && p.periodStart.startsWith('1970')
          const hasMismatch = c.closings.some((r) => r.closing.differencePoisha < -tol)
          return (
            <div
              key={c.counter.id}
              className={`rounded-xl p-3 ring-1 ${hasMismatch ? 'bg-rose-50/40 ring-rose-200' : 'bg-slate-50/60 ring-slate-200'}`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-semibold text-slate-800">{lang === 'bn' ? c.counter.nameBn : c.counter.name}</span>
              </div>
              {isToday && (
                <div className="mt-2 flex items-end justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500">
                      {s.openShift} · {p ? (neverClosed ? s.sinceStart : s.since(f.time(p.periodStart))) : ''}
                    </div>
                    <div className="text-xs text-slate-500">{s.expectedCash}</div>
                    <div className="text-2xl font-bold tabular-nums text-slate-900">
                      {p ? <Flash value={p.expectedPoisha}>{f.taka(p.expectedPoisha)}</Flash> : '…'}
                    </div>
                  </div>
                  {p && (
                    <div className="text-right text-xs leading-5 text-slate-600 tabular-nums">
                      <div>
                        {s.sales}: {f.taka(p.salesPoisha)} ({f.num(p.ticketCount)})
                      </div>
                      <div className={p.refundsPoisha ? 'text-rose-700' : ''}>
                        {s.refunds}: {f.taka(p.refundsPoisha)} ({f.num(p.refundCount)})
                      </div>
                    </div>
                  )}
                </div>
              )}
              {c.positionError ? <p className="mt-1 text-xs text-red-700">{err(c.positionError)}</p> : null}

              <div className="mt-3 border-t border-slate-200 pt-2">
                <div className="mb-1 text-xs font-medium text-slate-500">{isToday ? s.closingsToday : s.closingsDay}</div>
                {c.closings.length === 0 && <div className="text-xs text-slate-400">{s.noClosings}</div>}
                <ul className="space-y-2">
                  {c.closings.map(({ closing: cl, original }) => (
                    <li
                      key={cl.id}
                      className={`rounded-lg px-2 py-1.5 text-sm ${cl.differencePoisha < -tol ? 'bg-rose-100/70' : 'bg-white'}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="tabular-nums text-slate-700">{f.time(cl.periodEnd)}</span>
                        <Diff poisha={cl.differencePoisha} tolerance={tol} />
                      </div>
                      <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-slate-600 tabular-nums">
                        <span>
                          {s.expected}: {f.taka(cl.expectedPoisha)}
                        </span>
                        <span>
                          {s.actual}: {f.taka(cl.actualPoisha)}
                        </span>
                      </div>
                      {notes[cl.id] && <div className="mt-0.5 text-xs text-slate-700">{s.shortNote}: {notes[cl.id]} <DemoBadge /></div>}
                      {original && (
                        <div className="mt-0.5 text-xs text-slate-500">
                          <span className="mr-1 rounded bg-sky-100 px-1.5 py-0.5 text-sky-800">{s.corrected}</span>
                          <span className="line-through">{s.wasDiff(f.taka(original.differencePoisha))}</span>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )
        })}
      </div>
    </Card>
  )
}


// ---------------------------------------------------------------- SMS

export function SmsSection({ sms }: { sms: FakeSms[] }) {
  const s = useStrings(dashboardStrings)
  const f = useFormat()
  const [all, setAll] = useState(false)
  const shown = all ? sms : sms.slice(0, 6)
  return (
    <Card
      title={
        <>
          {s.sms} <span className="text-sm font-normal text-slate-500">({f.num(sms.length)})</span> <DemoBadge />
        </>
      }
    >
      {sms.length === 0 && <p className="text-sm text-slate-500">{s.noSms}</p>}
      <ul className="space-y-3">
        {shown.map((m) => (
          <li key={m.key} className="flex gap-3">
            <div className="mt-1 h-8 w-8 shrink-0 rounded-full bg-sky-100 text-center text-sm leading-8 text-sky-700">✉</div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs text-slate-500">
                <span className="font-medium tabular-nums text-slate-700">{f.digits(m.phoneMasked)}</span>
                <span className="tabular-nums">
                  {f.time(m.sentAt)} · <span className="text-emerald-700">✓ {s.smsSent}</span>
                </span>
              </div>
              <p className="mt-1 rounded-xl rounded-tl-sm bg-slate-100 px-3 py-2 text-sm leading-6 text-slate-800">{f.digits(m.body)}</p>
            </div>
          </li>
        ))}
      </ul>
      {sms.length > 6 && (
        <button onClick={() => setAll(!all)} className="mt-3 text-sm font-medium text-emerald-700 hover:underline">
          {all ? s.showLess : s.showAll(f.num(sms.length))}
        </button>
      )}
    </Card>
  )
}

/** Route name in the current language: Bangla first/last stop names when the trip detail is loaded. */
export function routeLabel(routeName: string, detail: TripDetail | undefined, lang: 'bn' | 'en'): string {
  if (lang !== 'bn' || !detail || detail.stops.length < 2) return routeName
  return `${detail.stops[0].nameBn} - ${detail.stops[detail.stops.length - 1].nameBn}`
}
