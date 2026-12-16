import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { getDepartureSheet, getTrip, qk } from '../../../api/endpoints'
import { fakeOperatorName } from '../../../api/fake/tenant'
import type { DepartureSheet, TripDetail } from '../../../api/types'
import { useUser } from '../../../auth/AuthProvider'
import { DemoBadge } from '../../../components/DemoBadge'
import { ErrorText } from '../../../components/ErrorText'
import { common } from '../../../i18n/common'
import { useStrings } from '../../../i18n/strings'
import { to } from '../../../routes'
import { PrintStyle } from '../components/PrintStyle'
import { crewForTrip } from '../crew'
import { counterBn, paperFmt as p, stopBn } from '../lib'
import { paperBn as t, ticketsStrings } from '../strings'

const BLANK = '\u00a0'.repeat(1) + '_'.repeat(22)

const css = `
@page { size: A4; margin: 12mm; }
.sheet { width: 210mm; min-height: 297mm; padding: 12mm; box-sizing: border-box; background: #fff; color: #000;
  font-size: 9.5pt; line-height: 1.35; }
.sheet h1 { font-size: 15pt; font-weight: 700; margin: 0; }
.sheet h2 { font-size: 10.5pt; font-weight: 700; margin: 4mm 0 1.5mm; }
.sheet table { width: 100%; border-collapse: collapse; }
.sheet th, .sheet td { border: 0.25mm solid #555; padding: 1mm 1.5mm; text-align: left; vertical-align: top; }
.sheet th { background: #eee; font-weight: 600; font-size: 8.5pt; }
.sheet td.n, .sheet th.n { text-align: right; white-space: nowrap; }
.sheet td.seat { font-weight: 700; font-family: ui-monospace, Consolas, monospace; white-space: nowrap; }
.sheet tr.cont td.seat { color: #777; font-weight: 400; }
.sheet thead { display: table-header-group; }
.sheet tr { break-inside: avoid; }
.sheet .meta { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1mm 6mm; margin-top: 3mm; }
  .sheet .blank { color: #666; letter-spacing: 0; }
.sheet .meta div span:first-child { color: #444; }
.sheet .sign { display: flex; justify-content: space-between; gap: 20mm; margin-top: 18mm; break-inside: avoid; }
.sheet .sign div { flex: 1; border-top: 0.3mm solid #000; padding-top: 1mm; text-align: center; }
.sheet .cols { display: grid; grid-template-columns: 1.3fr 1fr; gap: 6mm; break-inside: avoid; }
@media print {
  html, body, #root, main { margin: 0 !important; padding: 0 !important; background: #fff !important; min-height: 0 !important; }
  #root > div { min-height: 0 !important; }
  .sheet-stage { padding: 0 !important; display: block !important; }
  .sheet { width: auto; min-height: 0; padding: 0; box-shadow: none !important; }
  .sheet th { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}`

/** /counter/trips/:tripId/departure-sheet : A4 departure sheet print view (always Bangla on paper). */
export function DepartureSheetPage() {
  const s = useStrings(ticketsStrings)
  const c = useStrings(common)
  const { tripId = '' } = useParams()
  const user = useUser()
  const sheet = useQuery({ queryKey: qk.departureSheet(tripId), queryFn: () => getDepartureSheet(tripId) })
  const trip = useQuery({ queryKey: qk.trip(tripId), queryFn: () => getTrip(tripId), staleTime: 5 * 60_000 })
  const [preparing, setPreparing] = useState(false)

  // fetch the latest lines (and a fresh print timestamp) right before printing
  const printNow = async () => {
    setPreparing(true)
    try {
      await sheet.refetch()
      await document.fonts.ready
      requestAnimationFrame(() => window.print())
    } finally {
      setPreparing(false)
    }
  }

  return (
    <div>
      <PrintStyle css={css} />
      <div className="no-print border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[210mm] flex-wrap items-center gap-2 px-3 py-2">
          <button
            autoFocus
            disabled={!sheet.data || preparing}
            onClick={printNow}
            className="rounded bg-emerald-700 px-4 py-1.5 font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {preparing ? s.refreshing : s.printSheet}
          </button>
          <Link to={to.trip(tripId)} className="rounded border border-slate-300 px-3 py-1.5 hover:bg-slate-50">
            {s.backToTrip}
          </Link>
          <Link to={to.counter()} className="rounded border border-slate-300 px-3 py-1.5 hover:bg-slate-50">
            {c.navTrips}
          </Link>
          <span className="ml-auto text-xs text-slate-500">{s.sheetHint}</span>
        </div>
      </div>

      <div className="sheet-stage flex justify-center overflow-x-auto px-3 py-6">
        {sheet.isPending ? (
          <p className="text-slate-500">{c.loading}</p>
        ) : sheet.error ? (
          <ErrorText error={sheet.error} />
        ) : (
          <SheetPaper sheet={sheet.data} trip={trip.data} operatorName={fakeOperatorName(user.tenantId, 'bn')} />
        )}
      </div>
    </div>
  )
}

function SheetPaper({ sheet, trip, operatorName }: { sheet: DepartureSheet; trip: TripDetail | undefined; operatorName: string }) {
  const stops = trip?.stops
  const d = p.digits
  // crew from the setup store (decision 6); no match -> the backend's names, else blank lines to fill by hand
  const crew = crewForTrip(sheet.routeName, sheet.departsAt)
  const driverName = crew ? crew.driver : sheet.driverName
  const supervisorName = crew ? crew.supervisor : sheet.supervisorName
  const routeBn = stops && stops.length > 1 ? `${stops[0].nameBn} – ${stops[stops.length - 1].nameBn}` : sheet.routeName
  const seatsWithPassengers = new Set(sheet.lines.map((l) => l.seatNo)).size

  const perStop = (stops ?? []).map((st) => ({
    name: st.nameBn,
    time: st.departsAt,
    boarding: sheet.lines.filter((l) => l.boardingStop === st.name).length,
    dropping: sheet.lines.filter((l) => l.droppingStop === st.name).length,
  }))

  return (
    <div className="sheet shadow-lg">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6mm' }}>
        <div>
          <div style={{ fontSize: '12pt', fontWeight: 700 }}>
            {operatorName}
            <DemoBadge />
          </div>
          <h1>{t.sheetTitle}</h1>
        </div>
        <div style={{ textAlign: 'right', fontSize: '8.5pt' }}>
          <div>
            {t.printedAt}: {p.dateTime(sheet.printedAt)}
          </div>
        </div>
      </div>

      <div className="meta">
        <div>
          <span>{t.route}: </span>
          <b>{routeBn}</b>
        </div>
        <div>
          <span>{t.departure}: </span>
          <b>
            {p.date(sheet.departsAt)} {p.time(sheet.departsAt)}
          </b>
        </div>
        <div>
          <span>{t.bus}: </span>
          <b>{sheet.busRegistrationNo}</b>
          {trip && ` (${t[`busType_${trip.bus.busType}`]})`}
        </div>
        <div>
          <span>{t.driver}: </span>
          {driverName ? <b>{driverName}</b> : <span className="blank">{BLANK}</span>}
          {crew && <DemoBadge />}
        </div>
        <div>
          <span>{t.supervisor}: </span>
          {supervisorName ? <b>{supervisorName}</b> : <span className="blank">{BLANK}</span>}
          {crew && <DemoBadge />}
        </div>
        <div>
          <span>{t.seatsWithPassengers}: </span>
          <b>{d(String(seatsWithPassengers))}</b>
          {trip && ` / ${d(String(trip.layout.seats.length))}`}
        </div>
      </div>

      <h2>
        {t.tickets}: {d(String(sheet.totalTickets))}
      </h2>
      {sheet.lines.length === 0 ? (
        <p>{t.noPassengers}</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th className="n">{t.colNo}</th>
              <th>{t.colSeat}</th>
              <th>{t.colName}</th>
              <th>{t.colPhone}</th>
              <th>{t.colJourney}</th>
              <th className="n">{t.colFare}</th>
              <th>{t.colCounter}</th>
            </tr>
          </thead>
          <tbody>
            {sheet.lines.map((l, i) => {
              const cont = i > 0 && sheet.lines[i - 1].seatNo === l.seatNo
              return (
                <tr key={i} className={cont ? 'cont' : ''}>
                  <td className="n">{d(String(i + 1))}</td>
                  <td className="seat">{l.seatNo}</td>
                  <td>{l.passengerName}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{l.passengerPhone ?? '—'}</td>
                  <td>
                    {stopBn(stops, l.boardingStop)} → {stopBn(stops, l.droppingStop)}
                  </td>
                  <td className="n">{p.taka(l.farePoisha)}</td>
                  <td>{counterBn(l.counterName) ?? t.noCounter}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}

      <div className="cols">
        <div>
          <h2>{t.totalsByCounter}</h2>
          <table>
            <thead>
              <tr>
                <th>{t.counter}</th>
                <th className="n">{t.tickets}</th>
                <th className="n">{t.amount}</th>
              </tr>
            </thead>
            <tbody>
              {sheet.totalsByCounter.map((ct, i) => (
                <tr key={i}>
                  <td>{counterBn(ct.counterName) ?? t.noCounter}</td>
                  <td className="n">{d(String(ct.tickets))}</td>
                  <td className="n">{p.taka(ct.farePoisha)}</td>
                </tr>
              ))}
              <tr>
                <td>
                  <b>{t.total}</b>
                </td>
                <td className="n">
                  <b>{d(String(sheet.totalTickets))}</b>
                </td>
                <td className="n">
                  <b>{p.taka(sheet.totalFarePoisha)}</b>
                </td>
              </tr>
            </tbody>
          </table>
          <p style={{ marginTop: '2mm' }}>
            {t.emptySegments}: <b>{d(String(sheet.emptySeatSegments))}</b>
            <br />
            <span style={{ fontSize: '7.5pt', color: '#444' }}>{t.emptySegmentsHint}</span>
          </p>
        </div>
        {perStop.length > 0 && (
          <div>
            <h2>{t.byStop}</h2>
            <table>
              <thead>
                <tr>
                  <th>{t.stop}</th>
                  <th className="n">{t.departure}</th>
                  <th className="n">{t.boarding}</th>
                  <th className="n">{t.dropping}</th>
                </tr>
              </thead>
              <tbody>
                {perStop.map((st) => (
                  <tr key={st.name}>
                    <td>{st.name}</td>
                    <td className="n">{p.time(st.time)}</td>
                    <td className="n">{d(String(st.boarding))}</td>
                    <td className="n">{d(String(st.dropping))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="sign">
        <div>{t.counterSign}</div>
        <div>
          {t.supervisorSign}
          {supervisorName ? ` (${supervisorName})` : ''}
        </div>
      </div>
    </div>
  )
}
