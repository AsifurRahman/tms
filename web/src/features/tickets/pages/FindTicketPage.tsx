import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { getTicketByNo, qk } from '../../../api/endpoints'
import { isApiError } from '../../../api/errors'
import { fakeTicketPrefix } from '../../../api/fake/tickets'
import type { Refund, Ticket } from '../../../api/types'
import { useUser } from '../../../auth/AuthProvider'
import { ErrorText } from '../../../components/ErrorText'
import { useI18n } from '../../../i18n/I18nProvider'
import { useStrings } from '../../../i18n/strings'
import { useFormat } from '../../../i18n/useFormat'
import { to } from '../../../routes'
import { CancelPanel, RefundResult } from '../components/CancelPanel'
import { useNow, useTripOf } from '../hooks'
import { busTypeLabel, counterBn, normalizeTicketNo, routeLabel, stopBn } from '../lib'
import { ticketsStrings } from '../strings'

/** /counter/tickets?no= : find by number, reprint, cancel with refund quote. */
export function FindTicketPage() {
  const s = useStrings(ticketsStrings)
  const user = useUser()
  const [params, setParams] = useSearchParams()
  const raw = params.get('no') ?? ''
  const prefix = fakeTicketPrefix(user.tenantId)
  const ticketNo = raw ? normalizeTicketNo(raw, prefix) : ''
  const [input, setInput] = useState(raw)
  const inputRef = useRef<HTMLInputElement>(null)

  // keep the box in step with the URL (e.g. back/forward, links from other screens)
  useEffect(() => setInput(raw), [raw])

  const q = useQuery({
    queryKey: qk.ticketByNo(ticketNo),
    queryFn: () => getTicketByNo(ticketNo),
    enabled: !!ticketNo,
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const v = input.trim()
    if (!v) return
    const norm = normalizeTicketNo(v, prefix)
    setParams({ no: norm })
    if (norm === ticketNo) q.refetch()
  }

  const notFound = isApiError(q.error, 'NOT_FOUND')

  return (
    <div className="mx-auto max-w-4xl p-4">
      <h1 className="text-2xl font-semibold">{s.findTitle}</h1>
      <form onSubmit={submit} className="mt-3 flex flex-wrap items-end gap-2">
        <label className="block flex-1">
          <span className="text-sm text-slate-600">{s.ticketNoLabel}</span>
          <input
            ref={inputRef}
            autoFocus
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onFocus={(e) => e.target.select()}
            placeholder={s.ticketNoPlaceholder}
            className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 font-mono text-xl uppercase tracking-wide focus:border-emerald-600 focus:outline-none"
          />
        </label>
        <button className="rounded bg-emerald-700 px-5 py-2.5 text-lg font-semibold text-white hover:bg-emerald-800">
          {s.search}
        </button>
      </form>
      <p className="mt-1 text-xs text-slate-500">{s.findHint}</p>

      {ticketNo && (
        <div className="mt-4">
          {q.isFetching && !q.data && <p className="text-slate-500">{s.searchingFor(ticketNo)}</p>}
          {notFound ? (
            <p className="rounded bg-amber-50 px-3 py-2 text-amber-800">{s.notFound(ticketNo)}</p>
          ) : (
            <ErrorText error={q.error} />
          )}
          {q.data && <TicketDetails key={q.data.id} ticket={q.data} onAfterCancel={() => inputRef.current?.focus()} />}
        </div>
      )}
    </div>
  )
}

function TicketDetails({ ticket, onAfterCancel }: { ticket: Ticket; onAfterCancel: () => void }) {
  const s = useStrings(ticketsStrings)
  const f = useFormat()
  const { lang } = useI18n()
  const trip = useTripOf(ticket)
  const now = useNow(30_000)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [done, setDone] = useState<{ refund: Refund; quoted: number } | null>(null)

  const cancelled = ticket.status === 'CANCELLED'
  const departed = new Date(ticket.boardingDepartsAt).getTime() <= now.getTime()
  const stopName = (n: string) => (lang === 'bn' ? stopBn(trip.data?.stops, n) : n)
  const counter = lang === 'bn' ? counterBn(ticket.counterName) : ticket.counterName

  const rows: [string, ReactNode][] = [
    [s.passenger, <b key="n">{ticket.passengerName}</b>],
    [s.phone, ticket.passengerPhone ? <span className="font-mono">{f.digits(ticket.passengerPhone)}</span> : '—'],
    [
      s.journey,
      <span key="j" className="font-semibold">
        {stopName(ticket.boardingStop)} → {stopName(ticket.droppingStop)}
      </span>,
    ],
    [s.departure, `${f.date(ticket.boardingDepartsAt)} ${f.time(ticket.boardingDepartsAt)}`],
    [s.bus, trip.data ? `${trip.data.bus.registrationNo} · ${busTypeLabel(trip.data.bus.busType, lang)}` : '…'],
    [s.trip, trip.data ? `${routeLabel(trip.data, lang)} · ${f.date(trip.data.departsAt)} ${f.time(trip.data.departsAt)}` : '…'],
    [s.fare, <b key="f">{f.taka(ticket.farePoisha)}</b>],
    [s.soldAt, f.dateTime(ticket.soldAt)],
    [s.soldBy, counter ?? '—'],
  ]

  return (
    <div>
      <section className="rounded-lg bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-sm text-slate-500">{s.ticketNoLabel}</div>
            <div className="font-mono text-3xl font-bold tracking-wide">{ticket.ticketNo}</div>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-center">
              <div className="text-sm text-slate-500">{s.seat}</div>
              <div className="rounded-lg border-2 border-slate-800 px-3 font-mono text-3xl font-bold">{ticket.seatNo}</div>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-sm font-semibold ${cancelled ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'}`}
            >
              {cancelled ? s.status_CANCELLED : s.status_SOLD}
            </span>
          </div>
        </div>

        <dl className="mt-4 grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 border-b border-slate-100 pb-1">
              <dt className="text-slate-500">{k}</dt>
              <dd className="text-right">{v}</dd>
            </div>
          ))}
        </dl>

        {cancelled && !done && <p className="mt-3 rounded bg-red-50 px-3 py-2 text-sm text-red-800">{s.cancelledNoRefundInfo}</p>}
        {!cancelled && departed && <p className="mt-3 rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">{s.departedNoCancel}</p>}

        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            to={to.ticketPrint(ticket.id, { auto: true })}
            className="rounded bg-emerald-700 px-4 py-2 font-semibold text-white hover:bg-emerald-800"
          >
            🖨 {s.reprint}
          </Link>
          {!cancelled && !departed && !cancelOpen && (
            <button
              onClick={() => setCancelOpen(true)}
              className="rounded border-2 border-red-300 px-4 py-2 font-semibold text-red-700 hover:bg-red-50"
            >
              {s.cancelTicket}
            </button>
          )}
          <Link
            to={to.trip(ticket.tripId, { from: ticket.fromSeq, to: ticket.toSeq })}
            className="rounded border border-slate-300 px-4 py-2 hover:bg-slate-50"
          >
            {s.openTrip}
          </Link>
          <Link to={to.departureSheet(ticket.tripId)} className="rounded border border-slate-300 px-4 py-2 hover:bg-slate-50">
            {s.departureSheet}
          </Link>
        </div>
      </section>

      {cancelOpen && (
        <CancelPanel
          ticket={ticket}
          onClose={() => setCancelOpen(false)}
          onDone={(refund, quoted) => {
            setDone({ refund, quoted })
            setCancelOpen(false)
            onAfterCancel()
          }}
        />
      )}
      {done && <RefundResult refund={done.refund} quotedPoisha={done.quoted} />}
    </div>
  )
}
