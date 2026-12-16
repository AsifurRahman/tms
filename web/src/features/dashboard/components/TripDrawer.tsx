import { useEffect } from 'react'
import type { DepartureSheet, TripDetail, TripSummary } from '../../../api/types'
import { common } from '../../../i18n/common'
import { useI18n } from '../../../i18n/I18nProvider'
import { useStrings } from '../../../i18n/strings'
import { useFormat } from '../../../i18n/useFormat'
import { dashboardStrings } from '../strings'
import { routeLabel, useCounterName, tripStatusLabel } from './sections'
import { FAKE_COUNTERS } from '../../../api/fake'
import { Bar, occupancyColor } from './ui'

/** Read-only trip detail: summary + departure-sheet lines. Bottom sheet on phone, side drawer on desktop. */
export function TripDrawer({
  trip,
  sheet,
  detail,
  onClose,
}: {
  trip: TripSummary
  sheet?: DepartureSheet
  detail?: TripDetail
  onClose: () => void
}) {
  const s = useStrings(dashboardStrings)
  const c = useStrings(common)
  const f = useFormat()
  const { lang } = useI18n()
  const counterName = useCounterName()
  const stopName = (name: string) => {
    const st = detail?.stops.find((x) => x.name === name)
    return st && lang === 'bn' ? st.nameBn : name
  }
  const cName = (name: string | null) => counterName(name, FAKE_COUNTERS.find((x) => x.name === name))

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const occ = trip.seatsTotal ? trip.seatsSold / trip.seatsTotal : 0
  const st = tripStatusLabel(trip, s)

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-end sm:items-stretch" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div className="relative flex max-h-[88vh] w-full flex-col rounded-t-2xl bg-white shadow-xl sm:max-h-none sm:max-w-xl sm:rounded-none">
        <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-slate-300 sm:hidden" />
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-4">
          <div>
            <div className="text-xl font-bold text-slate-900">
              {f.time(trip.departsAt)} · {routeLabel(trip.routeName, detail, lang)}
            </div>
            <div className="mt-0.5 text-sm text-slate-500">
              {f.digits(trip.busRegistrationNo)} · {trip.busType === 'AC' ? s.ac : s.nonAc}
            </div>
            {sheet && (sheet.driverName || sheet.supervisorName) && (
              <div className="mt-0.5 text-sm text-slate-500">
                {sheet.driverName && (
                  <>
                    {s.driver}: {sheet.driverName}
                  </>
                )}
                {sheet.driverName && sheet.supervisorName && ' · '}
                {sheet.supervisorName && (
                  <>
                    {s.supervisor}: {sheet.supervisorName}
                  </>
                )}
              </div>
            )}
          </div>
          <button onClick={onClose} className="rounded-full px-3 py-1 text-sm text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50">
            {c.close}
          </button>
        </div>

        <div className="overflow-y-auto p-4">
          <div className="mb-4 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-slate-50 p-2">
              <div className="text-xs text-slate-500">{s.occupancy}</div>
              <div className="text-lg font-bold tabular-nums">{s.seatsSold(f.num(trip.seatsSold), f.num(trip.seatsTotal))}</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-2">
              <div className="text-xs text-slate-500">{s.ticketsSold}</div>
              <div className="text-lg font-bold tabular-nums">{sheet ? f.num(sheet.totalTickets) : '…'}</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-2">
              <div className="text-xs text-slate-500">{s.total}</div>
              <div className="text-lg font-bold tabular-nums">{sheet ? f.taka(sheet.totalFarePoisha) : '…'}</div>
            </div>
          </div>
          <div className="mb-4 flex items-center gap-3">
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ring-1 ${st.cls}`}>{st.label}</span>
            <Bar fraction={occ} color={occupancyColor(occ)} />
          </div>

          {sheet && sheet.totalsByCounter.length > 0 && (
            <div className="mb-4 flex flex-wrap gap-2">
              {sheet.totalsByCounter.map((ct) => (
                <span key={ct.counterName ?? '-'} className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs text-emerald-900 ring-1 ring-emerald-100">
                  {cName(ct.counterName)}: {f.num(ct.tickets)} · {f.taka(ct.farePoisha)}
                </span>
              ))}
            </div>
          )}

          <div className="mb-2 flex items-baseline justify-between">
            <h3 className="font-semibold text-slate-800">{s.departureSheet}</h3>
            <span className="text-xs text-slate-400">{s.readOnly}</span>
          </div>
          {!sheet && <p className="text-sm text-slate-500">{c.loading}</p>}
          {sheet && sheet.lines.length === 0 && <p className="text-sm text-slate-500">{s.noPassengers}</p>}
          {sheet && sheet.lines.length > 0 && (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="py-1 pr-2 font-medium">{s.seat}</th>
                  <th className="py-1 pr-2 font-medium">{s.passenger}</th>
                  <th className="py-1 pr-2 font-medium">{s.fromTo}</th>
                  <th className="py-1 text-right font-medium">{s.fare}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sheet.lines.map((l, i) => (
                  <tr key={`${l.seatNo}-${i}`} className="align-top">
                    <td className="py-1.5 pr-2 font-semibold">{l.seatNo}</td>
                    <td className="py-1.5 pr-2">
                      <div>{l.passengerName}</div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        {l.passengerPhone ? f.digits(l.passengerPhone) : ''} {l.passengerPhone && '·'} {cName(l.counterName)}
                      </div>
                    </td>
                    <td className="py-1.5 pr-2 text-xs">
                      {stopName(l.boardingStop)} → {stopName(l.droppingStop)}
                    </td>
                    <td className="py-1.5 text-right tabular-nums">{f.taka(l.farePoisha)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {sheet && <p className="mt-3 text-xs text-slate-500">{s.emptySegments(f.num(sheet.emptySeatSegments))}</p>}
        </div>
      </div>
    </div>
  )
}
