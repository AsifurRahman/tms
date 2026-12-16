import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { isApiError } from '../../../api/errors'
import { cancelTicket, getSeatMap, getTrip, holdSeat, qk, releaseHold, sellTicket } from '../../../api/endpoints'
import { fakeSegmentFare } from '../../../api/fake/selling'
import type { SeatState, Ticket, TripDetail } from '../../../api/types'
import { useSessionInfo } from '../../../auth/AuthProvider'
import { DemoBadge } from '../../../components/DemoBadge'
import { ErrorText } from '../../../components/ErrorText'
import { common } from '../../../i18n/common'
import { useI18n } from '../../../i18n/I18nProvider'
import { useStrings } from '../../../i18n/strings'
import { useErrorMessage, useFormat } from '../../../i18n/useFormat'
import { to } from '../../../routes'
import { SeatLegend, SeatMapView } from '../components/SeatMapView'
import { defaultSegment, mmss, normalisePhone, normaliseSeatNo, stopName } from '../lib'
import { sellingStrings } from '../strings'
import { useHolds, type LocalHold } from '../useHolds'

/** /counter/trips/:tripId?from=&to= : stop pick, seat map, hold, sell. */
export function TripPage() {
  const { tripId = '' } = useParams()
  const c = useStrings(common)
  const trip = useQuery({ queryKey: qk.trip(tripId), queryFn: () => getTrip(tripId), refetchInterval: 60_000 })

  if (trip.isPending) return <p className="p-4 text-slate-500">{c.loading}</p>
  if (trip.error) return <ErrorText className="m-4" error={trip.error} />
  // keyed by trip: holds state (useHolds) and form state start fresh per trip
  return <TripScreen key={trip.data.id} trip={trip.data} />
}

type Flash = { kind: 'error' | 'info'; text: string } | null

type SellOutcome =
  | { kind: 'ok'; list: LocalHold[]; sold: Ticket[] }
  | { kind: 'blocked'; list: LocalHold[]; failed: string[]; error: null }
  | { kind: 'failed'; list: LocalHold[]; failed: string[]; error: unknown; rolledBack: string[]; rollbackProblem: string[]; stillSold?: Ticket[] }

interface BatchFail {
  failed: string[]
  kept: string[]
  rolledBack: string[]
  rollbackProblem: string[]
  reason: string
}

function TripScreen({ trip }: { trip: TripDetail }) {
  const s = useStrings(sellingStrings)
  const f = useFormat()
  const { lang } = useI18n()
  const errText = useErrorMessage()
  const info = useSessionInfo()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()

  // ---- segment (kept in the URL) ----
  const def = useMemo(() => defaultSegment(trip, info.counterStopName), [trip, info.counterStopName])
  const fromSeq = Number(params.get('from')) || def.from
  const toSeq = Number(params.get('to')) || def.to
  const segValid = toSeq > fromSeq
  useEffect(() => {
    if (!params.get('from') || !params.get('to'))
      setParams({ from: String(fromSeq), to: String(toSeq) }, { replace: true })
  }, [params, fromSeq, toSeq, setParams])

  const boardingStop = trip.stops.find((x) => x.seq === fromSeq)
  const salesOpen =
    trip.status === 'SCHEDULED' && !!boardingStop && new Date(boardingStop.departsAt).getTime() > Date.now()
  const fare = segValid ? fakeSegmentFare(trip.bus.busType, fromSeq, toSeq) : null

  // ---- seat map (polls every 5 s) ----
  const seatKey = qk.seatMap(trip.id, fromSeq, toSeq)
  const seatMap = useQuery({
    queryKey: seatKey,
    queryFn: () => getSeatMap(trip.id, fromSeq, toSeq),
    enabled: segValid,
    refetchInterval: 5000,
  })
  const states = useMemo(() => {
    const m: Record<string, SeatState> = {}
    for (const x of seatMap.data?.seats ?? []) m[x.seatNo] = x.state
    return m
  }, [seatMap.data])
  const counts = useMemo(() => {
    const k: Record<SeatState, number> = { FREE: 0, HELD_BY_ME: 0, HELD: 0, SOLD: 0 }
    for (const x of seatMap.data?.seats ?? []) k[x.state]++
    return k
  }, [seatMap.data])
  const refreshSeats = useCallback(() => qc.invalidateQueries({ queryKey: ['seatMap', trip.id] }), [qc, trip.id])

  // ---- my holds ----
  const { holds: allHolds, add, remove } = useHolds(trip.id)
  const holds = allHolds.filter((h) => h.fromSeq === fromSeq && h.toSeq === toSeq)
  const [flash, setFlash] = useState<Flash>(null)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!allHolds.length) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [allHolds.length])

  // Drop holds that expired on the clock, or that a fresh seat map no longer shows as mine (released/expired elsewhere).
  useEffect(() => {
    const gone = allHolds.filter((h) => {
      if (new Date(h.expiresAt).getTime() <= now) return true
      if (h.fromSeq !== fromSeq || h.toSeq !== toSeq || !seatMap.data) return false
      return seatMap.dataUpdatedAt > h.createdAtMs + 3000 && states[h.seatNo] !== 'HELD_BY_ME'
    })
    if (gone.length) {
      remove(gone.map((h) => h.allocationId))
      setFlash({ kind: 'error', text: s.holdExpired })
      refreshSeats()
    }
  }, [now, seatMap.dataUpdatedAt]) // eslint-disable-line react-hooks/exhaustive-deps

  // HELD_BY_ME seats this browser has no allocationId for (other tab / lost storage)
  const orphan = Object.entries(states).find(
    ([no, st]) => st === 'HELD_BY_ME' && !holds.some((h) => h.seatNo === no),
  )?.[0]

  // ---- refs for keyboard flow ----
  const seatInputRef = useRef<HTMLInputElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const [seatInput, setSeatInput] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [batchFail, setBatchFail] = useState<BatchFail | null>(null)
  const [soldBatch, setSoldBatch] = useState<{ tickets: Ticket[]; total: number } | null>(null)

  // ---- actions ----
  const hold = useMutation({
    mutationFn: (seatNo: string) => holdSeat(trip.id, { seatNo, fromSeq, toSeq }),
    onSuccess: (h, seatNo) => {
      add({ ...h, seatNo, fromSeq, toSeq, createdAtMs: Date.now() })
      setFlash(null)
      setSeatInput('')
      setTimeout(() => nameRef.current?.focus(), 0)
    },
    onError: (e) => setFlash({ kind: 'error', text: errText(e) }),
    onSettled: refreshSeats,
  })

  const releaseAll = useCallback(
    async (list: LocalHold[]) => {
      if (!list.length) return
      await Promise.all(
        list.map((h) =>
          releaseHold(h.allocationId).catch((e) => {
            // already expired / gone: nothing to release
            if (!isApiError(e, 'HOLD_NOT_ACTIVE') && !isApiError(e, 'NOT_FOUND')) throw e
          }),
        ),
      ).catch((e) => setFlash({ kind: 'error', text: errText(e) }))
      remove(list.map((h) => h.allocationId))
      refreshSeats()
    },
    [remove, refreshSeats, errText],
  )

  /**
   * Multi-seat sale is ALL OR NOTHING (owner decision 15). The backend sells one seat per call (no atomic multi-seat
   * endpoint), so the batch is simulated: 1) re-read the seat map and check EVERY hold is still mine and not about to
   * expire; if one is not, nothing is sold. 2) sell one by one; if one still fails (a race), cancel the ones already
   * sold in this batch. See NOTES.md for the backend gap.
   */
  const sell = useMutation({
    mutationFn: async (v: { name: string; phone: string; list: LocalHold[] }): Promise<SellOutcome> => {
      if (v.list.length > 1) {
        const fresh = await getSeatMap(trip.id, fromSeq, toSeq)
        const fresh_ = Object.fromEntries(fresh.seats.map((x) => [x.seatNo, x.state]))
        const lost = v.list.filter(
          (h) => fresh_[h.seatNo] !== 'HELD_BY_ME' || new Date(h.expiresAt).getTime() - Date.now() < 3000,
        )
        if (lost.length) return { kind: 'blocked', list: v.list, failed: lost.map((h) => h.seatNo), error: null }
      }
      const sold: Ticket[] = []
      for (const h of v.list) {
        try {
          sold.push(
            await sellTicket({ allocationId: h.allocationId, passengerName: v.name, passengerPhone: v.phone || undefined }),
          )
        } catch (error) {
          if (!sold.length) return { kind: 'failed', list: v.list, failed: [h.seatNo], error, rolledBack: [], rollbackProblem: [] }
          // undo the tickets of this batch that were already sold
          const rolledBack: string[] = []
          const rollbackProblem: string[] = []
          for (const t of sold) {
            try {
              await cancelTicket(t.id, { reason: 'multi-seat sale failed (rolled back)' })
              rolledBack.push(t.seatNo)
            } catch {
              rollbackProblem.push(t.seatNo)
            }
          }
          return { kind: 'failed', list: v.list, failed: [h.seatNo], error, rolledBack, rollbackProblem, stillSold: sold.filter((t) => rollbackProblem.includes(t.seatNo)) }
        }
      }
      return { kind: 'ok', list: v.list, sold }
    },
    onSuccess: (r, v) => {
      qc.invalidateQueries({ queryKey: qk.trips() })
      qc.invalidateQueries({ queryKey: qk.departureSheet(trip.id) })
      qc.invalidateQueries({ queryKey: ['cashPosition'] })
      if (r.kind === 'ok') {
        remove(v.list.map((h) => h.allocationId))
        setName('')
        setPhone('')
        if (r.sold.length === 1) {
          navigate(to.ticketPrint(r.sold[0].id, { auto: true }))
          return
        }
        setSoldBatch({ tickets: r.sold, total: v.list.length })
        return
      }
      // nothing was sold (or the sold part was cancelled again): drop the holds that are gone, keep the others
      const goneSeats = new Set<string>(r.kind === 'blocked' ? r.failed : [...r.failed, ...r.rolledBack])
      if (r.kind === 'failed' && (isApiError(r.error, 'SEAT_TAKEN') || isApiError(r.error, 'HOLD_NOT_ACTIVE') || isApiError(r.error, 'NOT_FOUND')))
        goneSeats.add(r.failed[0])
      remove(v.list.filter((h) => goneSeats.has(h.seatNo)).map((h) => h.allocationId))
      if (r.kind === 'failed' && r.stillSold?.length) {
        const sold = r.stillSold
        remove(v.list.filter((h) => sold.some((t) => t.seatNo === h.seatNo)).map((h) => h.allocationId))
        setSoldBatch({ tickets: sold, total: v.list.length })
      }
      setBatchFail({
        failed: r.failed,
        kept: v.list.filter((h) => !goneSeats.has(h.seatNo) && !(r.kind === 'failed' && r.stillSold?.some((t) => t.seatNo === h.seatNo))).map((h) => h.seatNo),
        rolledBack: r.kind === 'failed' ? r.rolledBack : [],
        rollbackProblem: r.kind === 'failed' ? r.rollbackProblem : [],
        reason: r.kind === 'failed' ? errText(r.error) : s.seatNoLongerHeld,
      })
    },
    onError: (e) => setFlash({ kind: 'error', text: errText(e) }),
    onSettled: refreshSeats,
  })

  // ---- handlers ----
  function onSeat(seatNo: string, state: SeatState) {
    setFormError(null)
    if (state === 'HELD_BY_ME') {
      const h = holds.find((x) => x.seatNo === seatNo)
      if (h) void releaseAll([h])
      else setFlash({ kind: 'info', text: s.orphanHold(seatNo) })
      return
    }
    if (state !== 'FREE') {
      setFlash({ kind: 'error', text: s.seatNotFree(seatNo) })
      return
    }
    hold.mutate(seatNo)
  }

  function onSeatInput(e: FormEvent) {
    e.preventDefault()
    const no = normaliseSeatNo(seatInput)
    if (!no) {
      if (holds.length) nameRef.current?.focus()
      return
    }
    const st = states[no]
    if (!trip.layout.seats.some((x) => x.seatNo === no)) setFlash({ kind: 'error', text: s.unknownSeat(no) })
    else onSeat(no, st ?? 'FREE')
  }

  function onSell(e: FormEvent) {
    e.preventDefault()
    if (!holds.length || sell.isPending) return
    const n = name.trim()
    if (!n) return setFormError(s.nameRequired)
    const p = normalisePhone(phone)
    if (p === null) return setFormError(s.phoneInvalid)
    setFormError(null)
    sell.mutate({ name: n, phone: p, list: holds })
  }

  function changeSegment(nextFrom: number, nextTo: number) {
    void releaseAll(holds)
    setFlash(null)
    setParams({ from: String(nextFrom), to: String(nextTo) }, { replace: true })
  }

  // F2 = seat input, Esc = release holds
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (soldBatch) return
      if (e.key === 'F2') {
        e.preventDefault()
        seatInputRef.current?.focus()
        seatInputRef.current?.select()
      } else if (e.key === 'Escape' && holds.length && !sell.isPending) {
        e.preventDefault()
        void releaseAll(holds)
        seatInputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  useEffect(() => {
    if (salesOpen) seatInputRef.current?.focus()
  }, [salesOpen, fromSeq, toSeq])

  const earliestExpiry = holds.length ? Math.min(...holds.map((h) => new Date(h.expiresAt).getTime())) : null
  const remaining = earliestExpiry ? earliestExpiry - now : null
  const lastStop = trip.stops[trip.stops.length - 1]

  return (
    <div className="mx-auto max-w-7xl p-4">
      {/* header */}
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link to={to.counter()} className="text-sm text-emerald-700 hover:underline">
          {s.allTrips}
        </Link>
        <h1 className="text-xl font-bold text-slate-800">{trip.routeName}</h1>
        <span className="text-slate-600">{f.time(trip.departsAt)}</span>
        <span className="font-mono text-sm text-slate-500">{trip.bus.registrationNo}</span>
        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
          {s[`busType_${trip.bus.busType}`]}
        </span>
        {trip.status !== 'SCHEDULED' && (
          <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">
            {s[`status_${trip.status}`]}
          </span>
        )}
        <Link
          to={to.departureSheet(trip.id)}
          className="ml-auto rounded border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
        >
          {s.departureSheet}
        </Link>
      </div>

      {/* stops + fare */}
      <div className="mb-4 flex flex-wrap items-end gap-4 rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
        <StopSelect
          label={s.boarding}
          value={fromSeq}
          options={trip.stops.filter((x) => x.seq !== lastStop.seq)}
          lang={lang}
          time={(i) => f.time(i)}
          onChange={(v) => changeSegment(v, v >= toSeq ? lastStop.seq : toSeq)}
        />
        <span className="pb-2 text-slate-400">→</span>
        <StopSelect
          label={s.dropping}
          value={toSeq}
          options={trip.stops.filter((x) => x.seq > fromSeq)}
          lang={lang}
          time={(i) => f.time(i)}
          onChange={(v) => changeSegment(fromSeq, v)}
        />
        <div className="ml-2">
          <div className="text-xs text-slate-500">
            {s.fare}
            <DemoBadge />
          </div>
          <div className="text-2xl font-bold text-emerald-800">{fare != null ? f.taka(fare) : s.fareUnknown}</div>
        </div>
        {!segValid && <p className="text-sm text-red-600">{s.segmentInvalid}</p>}
      </div>

      {!salesOpen && segValid && (
        <p className="mb-3 rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">{s.salesClosedHere}</p>
      )}
      {flash && (
        <p
          role="alert"
          className={`mb-3 rounded px-3 py-2 text-sm ${
            flash.kind === 'error' ? 'bg-red-50 text-red-700' : 'bg-sky-50 text-sky-800'
          }`}
        >
          {flash.text}
        </p>
      )}

      <div className="flex flex-wrap items-start gap-6">
        {/* seat map */}
        <section className="space-y-3">
          <form onSubmit={onSeatInput} className="flex items-end gap-2">
            <label className="block">
              <span className="text-xs text-slate-500">{s.seatInput}</span>
              <input
                ref={seatInputRef}
                value={seatInput}
                onChange={(e) => setSeatInput(e.target.value)}
                placeholder={s.seatInputPlaceholder}
                disabled={!salesOpen || !segValid}
                autoComplete="off"
                className="block w-28 rounded border border-slate-300 px-2 py-1.5 font-mono uppercase focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
              />
            </label>
            <button
              type="submit"
              disabled={!salesOpen || !segValid || hold.isPending}
              className="rounded bg-slate-700 px-3 py-1.5 text-sm text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {s.hold}
            </button>
            <span className="pb-2 text-xs text-slate-400">{s.seatInputHint}</span>
          </form>
          {seatMap.isPending && segValid && <p className="text-slate-500">…</p>}
          <ErrorText error={seatMap.error} />
          {seatMap.data && (
            <>
              <SeatMapView
                layout={trip.layout}
                states={states}
                onSeat={onSeat}
                disabled={!salesOpen || hold.isPending || sell.isPending}
              />
              <SeatLegend counts={counts} />
              <p className="text-xs text-slate-400">{s.lastUpdated(f.time(new Date(seatMap.dataUpdatedAt)))}</p>
            </>
          )}
        </section>

        {/* passenger panel */}
        <section className="min-w-80 flex-1 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-semibold text-slate-800">{s.passengerTitle}</h2>
          {orphan && !holds.some((h) => h.seatNo === orphan) && (
            <p className="mb-3 rounded bg-sky-50 px-3 py-2 text-xs text-sky-800">{s.orphanHold(orphan)}</p>
          )}
          {holds.length === 0 ? (
            <p className="text-sm text-slate-500">{s.noSeatHeld}</p>
          ) : (
            <form onSubmit={onSell} className="space-y-3">
              <div>
                <div className="mb-1 text-xs text-slate-500">{s.heldSeats}</div>
                <div className="flex flex-wrap gap-2">
                  {holds.map((h) => (
                    <span
                      key={h.allocationId}
                      className="inline-flex items-center gap-1 rounded border-2 border-amber-600 bg-amber-400 px-2 py-0.5 font-bold text-amber-950"
                    >
                      {f.digits(h.seatNo)}
                      <button
                        type="button"
                        tabIndex={-1}
                        title={s.releaseOne(h.seatNo)}
                        onClick={() => releaseAll([h])}
                        className="ml-1 text-amber-900 hover:text-red-700"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
                {remaining != null && (
                  <p className={`mt-1 text-xs ${remaining < 60_000 ? 'font-semibold text-red-600' : 'text-slate-500'}`}>
                    {s.holdExpires(f.digits(mmss(remaining)))}
                  </p>
                )}
              </div>
              <label className="block">
                <span className="text-sm text-slate-600">{s.name}</span>
                <input
                  ref={nameRef}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={100}
                  autoComplete="off"
                  className="mt-1 block w-full rounded border border-slate-300 px-3 py-2 text-lg focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
              </label>
              <label className="block">
                <span className="text-sm text-slate-600">{s.phone}</span>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  inputMode="tel"
                  autoComplete="off"
                  placeholder="01XXXXXXXXX"
                  className="mt-1 block w-full rounded border border-slate-300 px-3 py-2 font-mono text-lg focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
              </label>
              <div className="flex items-baseline justify-between border-t pt-3">
                <span className="text-sm text-slate-600">
                  {s.total}
                  {holds.length > 1 && <> ({s.perSeat(f.num(holds.length))})</>}
                  <DemoBadge />
                </span>
                <span className="text-2xl font-bold text-slate-900">
                  {fare != null ? f.taka(fare * holds.length) : '—'}
                </span>
              </div>
              {formError && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={sell.isPending}
                  className="flex-1 rounded bg-emerald-700 px-4 py-3 text-lg font-semibold text-white hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 disabled:opacity-60"
                >
                  {sell.isPending ? s.selling : holds.length > 1 ? s.sellN(f.num(holds.length)) : s.sell}
                </button>
                <button
                  type="button"
                  onClick={() => releaseAll(holds)}
                  disabled={sell.isPending}
                  className="rounded border border-slate-300 px-3 py-3 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  {s.release}
                </button>
              </div>
              <p className="text-xs text-slate-400">{s.keysHint}</p>
            </form>
          )}
        </section>
      </div>

      {batchFail && (
        <BatchFailDialog
          fail={batchFail}
          onClose={() => {
            setBatchFail(null)
            seatInputRef.current?.focus()
          }}
        />
      )}

      {soldBatch && <SoldDialog batch={soldBatch} onClose={() => {
        setSoldBatch(null)
        seatInputRef.current?.focus()
      }} />}
    </div>
  )
}

function StopSelect({
  label,
  value,
  options,
  lang,
  time,
  onChange,
}: {
  label: string
  value: number
  options: TripDetail['stops']
  lang: 'bn' | 'en'
  time: (i: string) => string
  onChange: (seq: number) => void
}) {
  return (
    <label className="block">
      <span className="text-xs text-slate-500">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 block min-w-44 rounded border border-slate-300 bg-white px-2 py-1.5 focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
      >
        {options.map((o) => (
          <option key={o.seq} value={o.seq}>
            {stopName(o, lang)} · {time(o.departsAt)}
          </option>
        ))}
      </select>
    </label>
  )
}

function SoldDialog({ batch, onClose }: { batch: { tickets: Ticket[]; total: number }; onClose: () => void }) {
  const s = useStrings(sellingStrings)
  const f = useFormat()
  const okRef = useRef<HTMLButtonElement>(null)
  useEffect(() => okRef.current?.focus(), [])
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/30 p-4" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div role="dialog" aria-modal className="w-full max-w-md rounded-lg bg-white p-5 shadow-xl">
        <h2 className="mb-1 text-lg font-semibold text-emerald-800">{s.soldTitle}</h2>
        <p className="mb-3 text-sm text-slate-600">{s.soldSome(f.num(batch.tickets.length), f.num(batch.total))}</p>
        <table className="mb-4 w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500">
              <th className="py-1">{s.seat}</th>
              <th>{s.ticketNo}</th>
              <th className="text-right">{s.fare}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {batch.tickets.map((t) => (
              <tr key={t.id} className="border-t">
                <td className="py-1.5 font-bold">{f.digits(t.seatNo)}</td>
                <td className="font-mono">{t.ticketNo}</td>
                <td className="text-right">{f.taka(t.farePoisha)}</td>
                <td className="text-right">
                  <a
                    href={to.ticketPrint(t.id, { auto: true })}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded border border-emerald-600 px-2 py-0.5 text-emerald-700 hover:bg-emerald-50"
                  >
                    {s.printTicket}
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <button ref={okRef} onClick={onClose} className="w-full rounded bg-slate-700 py-2 text-white hover:bg-slate-800">
          {s.done}
        </button>
      </div>
    </div>
  )
}

/** Multi-seat sale failed: nothing was sold. Says which seat failed and what is still held. */
function BatchFailDialog({ fail, onClose }: { fail: BatchFail; onClose: () => void }) {
  const s = useStrings(sellingStrings)
  const f = useFormat()
  const okRef = useRef<HTMLButtonElement>(null)
  useEffect(() => okRef.current?.focus(), [])
  const seats = (l: string[]) => l.map((x) => f.digits(x)).join(', ')
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/30 p-4" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div role="alertdialog" aria-modal className="w-full max-w-md rounded-lg bg-white p-5 shadow-xl">
        <h2 className="mb-1 text-lg font-semibold text-red-700">{s.batchFailTitle}</h2>
        <p className="mb-2 text-sm font-medium text-slate-800">{s.batchFailNothing}</p>
        <p className="mb-2 rounded bg-red-50 px-3 py-2 text-sm text-red-800">
          {s.batchFailSeat(seats(fail.failed))}: {fail.reason}
        </p>
        {fail.rolledBack.length > 0 && <p className="mb-2 text-sm text-slate-700">{s.batchRolledBack(seats(fail.rolledBack))}</p>}
        {fail.rollbackProblem.length > 0 && (
          <p className="mb-2 rounded bg-amber-50 px-3 py-2 text-sm text-amber-900">{s.batchRollbackProblem(seats(fail.rollbackProblem))}</p>
        )}
        {fail.kept.length > 0 && <p className="mb-2 text-sm text-slate-700">{s.batchKept(seats(fail.kept))}</p>}
        <p className="mb-4 text-sm text-slate-600">{s.batchChoose}</p>
        <button ref={okRef} onClick={onClose} className="w-full rounded bg-slate-700 py-2 text-white hover:bg-slate-800">
          {s.done}
        </button>
      </div>
    </div>
  )
}
