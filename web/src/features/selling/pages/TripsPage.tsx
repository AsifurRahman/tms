import { useQueries, useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router'
import { getTrip, getTrips, qk } from '../../../api/endpoints'
import type { TripDetail, TripSummary } from '../../../api/types'
import { useSessionInfo } from '../../../auth/AuthProvider'
import { DemoBadge } from '../../../components/DemoBadge'
import { ErrorText } from '../../../components/ErrorText'
import { common } from '../../../i18n/common'
import { useI18n } from '../../../i18n/I18nProvider'
import { useStrings } from '../../../i18n/strings'
import { useFormat } from '../../../i18n/useFormat'
import { to } from '../../../routes'
import { myStopSeq, stopName } from '../lib'
import { sellingStrings } from '../strings'

interface Row {
  trip: TripSummary
  detail?: TripDetail
  /** departure at my counter's stop (falls back to origin departure) */
  departsHere: string
  myStopLabel: string | null
  leftMyStop: boolean
}

/** /counter: today's trips, departure time at my counter's stop, keyboard-openable. */
export function TripsPage() {
  const s = useStrings(sellingStrings)
  const c = useStrings(common)
  const f = useFormat()
  const { lang } = useI18n()
  const info = useSessionInfo()
  const navigate = useNavigate()

  const trips = useQuery({ queryKey: qk.trips(), queryFn: () => getTrips(), refetchInterval: 30_000 })
  // Trip details give the departure time at my stop (the list has only the origin time). Few trips a day, so one call each.
  const details = useQueries({
    queries: (trips.data ?? []).map((t) => ({ queryKey: qk.trip(t.id), queryFn: () => getTrip(t.id), staleTime: 60_000 })),
  })

  const now = Date.now()
  const rows: Row[] = useMemo(() => {
    return (trips.data ?? [])
      .map((trip, i) => {
        const detail = details[i]?.data
        const seq = detail ? myStopSeq(detail, info.counterStopName) : null
        const stop = detail && seq != null ? detail.stops.find((x) => x.seq === seq) : undefined
        const departsHere = stop?.departsAt ?? trip.departsAt
        return {
          trip,
          detail,
          departsHere,
          myStopLabel: stop && seq !== 1 ? stopName(stop, lang) : null,
          leftMyStop: trip.status === 'SCHEDULED' && new Date(departsHere).getTime() <= now,
        }
      })
      .sort((a, b) => a.departsHere.localeCompare(b.departsHere))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trips.data, details.map((d) => d.dataUpdatedAt).join(), info.counterStopName, lang])

  const nextId = rows.find((r) => r.trip.status === 'SCHEDULED' && !r.leftMyStop)?.trip.id
  const nextRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    nextRef.current?.focus()
  }, [nextId])

  return (
    <div className="mx-auto max-w-5xl p-4">
      <div className="mb-3 flex items-baseline gap-3">
        <h1 className="text-2xl font-bold text-slate-800">{s.tripsTitle}</h1>
        <span className="text-sm text-slate-500">{f.date(new Date())}</span>
        <span className="ml-auto text-xs text-slate-400">{s.openHint}</span>
      </div>
      {trips.isPending && <p className="text-slate-500">{c.loading}</p>}
      <ErrorText error={trips.error} />
      {trips.data && trips.data.length === 0 && <p className="text-slate-500">{s.noTrips}</p>}
      {rows.length > 0 && (
        <div
          className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm"
          onKeyDown={(e) => {
            // Up/Down arrows move between trips, Enter opens (native button)
            if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
            const btns = Array.from(e.currentTarget.querySelectorAll('button'))
            const i = btns.indexOf(document.activeElement as HTMLButtonElement)
            const next = btns[Math.max(0, Math.min(btns.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]
            next?.focus()
            e.preventDefault()
          }}
        >
          <div className="grid grid-cols-[8rem_1fr_12rem_6rem_9rem_8rem] gap-2 border-b bg-slate-50 px-4 py-2 text-xs font-semibold uppercase text-slate-500">
            <span>{s.colTime}</span>
            <span>{s.colRoute}</span>
            <span>{s.colBus}</span>
            <span>{s.colType}</span>
            <span>{s.colSeats}</span>
            <span>{s.colStatus}</span>
          </div>
          {rows.map((r) => {
            const t = r.trip
            const dim = t.status !== 'SCHEDULED' || r.leftMyStop
            const isNext = t.id === nextId
            const free = t.seatsTotal - t.seatsSold
            const statusLabel = r.leftMyStop ? s.status_LEFT_MY_STOP : s[`status_${t.status}`]
            return (
              <button
                key={t.id}
                ref={isNext ? nextRef : undefined}
                onClick={() => navigate(to.trip(t.id))}
                className={`grid w-full grid-cols-[8rem_1fr_12rem_6rem_9rem_8rem] items-center gap-2 border-b border-slate-100 px-4 py-3 text-left last:border-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 ${
                  isNext ? 'bg-emerald-50 hover:bg-emerald-100' : 'hover:bg-slate-50'
                } ${dim ? 'opacity-50' : ''}`}
              >
                <span>
                  <span className={`block text-lg font-semibold ${isNext ? 'text-emerald-800' : 'text-slate-800'}`}>
                    {f.time(r.departsHere)}
                  </span>
                  {r.myStopLabel && (
                    <span className="text-xs text-slate-500">
                      {s.atMyStop(r.myStopLabel)}
                      <DemoBadge />
                    </span>
                  )}
                </span>
                <span className="font-medium text-slate-700">
                  {t.routeName}
                  {isNext && (
                    <span className="ml-2 rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-semibold text-white">
                      {s.nextDeparture}
                    </span>
                  )}
                </span>
                <span className="font-mono text-sm text-slate-600">{t.busRegistrationNo}</span>
                <span className="text-sm">
                  <span
                    className={`rounded px-2 py-0.5 text-xs font-semibold ${
                      t.busType === 'AC' ? 'bg-sky-100 text-sky-800' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {s[`busType_${t.busType}`]}
                  </span>
                </span>
                <span className="text-sm">
                  <span className={`block font-semibold ${free === 0 ? 'text-red-600' : 'text-slate-800'}`}>
                    {s.seatsFree(f.num(free))}
                  </span>
                  <span className="text-xs text-slate-500">{s.soldOfTotal(f.num(t.seatsSold), f.num(t.seatsTotal))}</span>
                </span>
                <span
                  className={`text-sm ${
                    t.status === 'CANCELLED' ? 'text-red-600' : dim ? 'text-slate-500' : 'text-emerald-700'
                  }`}
                >
                  {statusLabel}
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
