import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { closeCash, getCashPosition, getClosings, qk } from '../../../api/endpoints'
import { getClosingNotes, saveClosingNote } from '../../../api/fake/dashboard'
import { getPolicy, setupQk } from '../../../api/fake/setup'
import { takaToPoisha, todayDhaka } from '../../../api/format'
import type { CashClosing, CashPosition } from '../../../api/types'
import { DemoBadge } from '../../../components/DemoBadge'
import { ErrorText } from '../../../components/ErrorText'
import { common } from '../../../i18n/common'
import { useStrings } from '../../../i18n/strings'
import { useFormat } from '../../../i18n/useFormat'
import { cashStrings } from '../strings'

/** The backend returns 1970-01-01 as periodStart for a counter that never closed. */
const isEpoch = (iso: string) => new Date(iso).getFullYear() < 1990

/** Owner decision 17: red only when short by MORE than the tolerance (default 0 = any shortfall is red). */
function diffClass(d: number, tolerance: number) {
  return d < -tolerance ? 'text-red-700' : d < 0 ? 'text-slate-600' : d > 0 ? 'text-amber-600' : 'text-green-700'
}

function Diff({ value, long, tolerance }: { value: number; long?: boolean; tolerance: number }) {
  const s = useStrings(cashStrings)
  const f = useFormat()
  const label = value < 0 ? s.short : value > 0 ? s.over : s.exact
  return (
    <span className={`font-semibold ${diffClass(value, tolerance)}`}>
      {value > 0 ? '+' : ''}
      {f.taka(value)}
      {long && <span className="ml-2 text-sm font-normal">({label})</span>}
    </span>
  )
}

/** /counter/cash : my cash position, close shift, today's closings. */
export function CashPage() {
  const s = useStrings(cashStrings)
  const c = useStrings(common)
  const f = useFormat()
  const qc = useQueryClient()
  const [input, setInput] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [note, setNote] = useState('')
  const [receipt, setReceipt] = useState<CashClosing | null>(null)
  const today = todayDhaka()

  const position = useQuery({ queryKey: qk.cashPosition(), queryFn: () => getCashPosition(), refetchInterval: 10_000 })
  const closings = useQuery({ queryKey: qk.closings(today), queryFn: () => getClosings(today) })

  // FAKE tolerance from the setup store (stands in for GET /api/v1/setup/policy); default 0
  const policy = useQuery({ queryKey: setupQk.policy(), queryFn: getPolicy })
  const tolerance = policy.data?.cashShortfallTolerancePoisha ?? 0

  const close = useMutation({
    mutationFn: (v: { poisha: number; note: string }) => closeCash(v.poisha).then((r) => ({ r, note: v.note })),
    onSuccess: ({ r: result, note: n }) => {
      if (n.trim()) saveClosingNote(result.id, n.trim())
      setNote('')
      setReceipt(result)
      setConfirming(false)
      setInput('')
      void qc.invalidateQueries({ queryKey: ['cashPosition'] })
      void qc.invalidateQueries({ queryKey: ['closings'] })
    },
    onError: () => setConfirming(false),
  })

  const pos = position.data
  const actual = takaToPoisha(input)
  const valid = input.trim() !== '' && Number.isFinite(actual) && actual >= 0
  const liveDiff = pos && valid ? actual - pos.expectedPoisha : null
  const needsNote = liveDiff !== null && liveDiff < -tolerance
  const noteOk = !needsNote || note.trim().length >= 3

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4">
      <h1 className="text-2xl font-bold">{s.title}</h1>

      <div className="grid gap-6 lg:grid-cols-2">
        <PositionCard pos={pos} loading={position.isLoading} error={position.error} />

        <section className="space-y-3 rounded-lg bg-white p-5 shadow no-print">
          <h2 className="text-lg font-semibold">{s.closeTitle}</h2>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (valid && pos && noteOk) setConfirming(true)
            }}
          >
            <label className="block">
              <span className="text-sm text-slate-600">{s.counted}</span>
              <input
                inputMode="decimal"
                autoComplete="off"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={s.countedHint}
                className="mt-1 w-full rounded border border-slate-300 px-3 py-3 text-2xl tabular-nums focus:border-emerald-600 focus:outline-none"
              />
            </label>
            {input.trim() !== '' && !valid && <p className="text-sm text-red-700">{s.invalidAmount}</p>}
            {liveDiff !== null && (
              <div className="rounded bg-slate-50 px-3 py-2">
                <span className="mr-2 text-sm text-slate-600">{s.difference}:</span>
                <Diff value={liveDiff} long tolerance={tolerance} />
              </div>
            )}
            {needsNote && (
              <label className="block rounded border border-red-300 bg-red-50 p-3">
                <span className="text-sm font-semibold text-red-800">
                  {s.shortNoteLabel(f.taka(Math.abs(liveDiff!)))} <DemoBadge />
                </span>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={2}
                  placeholder={s.shortNoteHint}
                  className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
                />
              </label>
            )}
            {liveDiff !== null && liveDiff < 0 && !needsNote && <p className="text-xs text-slate-500">{s.withinTolerance(f.taka(tolerance))}</p>}
            <ErrorText error={close.error} />
            <button
              type="submit"
              disabled={!valid || !pos || !noteOk || close.isPending}
              className="w-full rounded bg-emerald-700 px-4 py-3 text-lg font-semibold text-white disabled:opacity-40"
            >
              {close.isPending ? s.closing : s.closeBtn}
            </button>
          </form>
        </section>
      </div>

      {receipt && <ReceiptCard closing={receipt} counterName={pos?.counterName} tolerance={tolerance} onDismiss={() => setReceipt(null)} />}

      <section className="rounded-lg bg-white p-5 shadow no-print">
        <h2 className="mb-3 text-lg font-semibold">{s.todayTitle}</h2>
        {closings.isLoading && <p className="text-slate-500">{c.loading}</p>}
        <ErrorText error={closings.error} />
        {closings.data && <ClosingsTable rows={closings.data} counterId={pos?.counterId} tolerance={tolerance} />}
      </section>

      {confirming && pos && valid && (
        <div className="no-print fixed inset-0 z-20 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md space-y-4 rounded-lg bg-white p-6 shadow-xl">
            <h3 className="text-lg font-semibold">{s.confirmTitle}</h3>
            <dl className="space-y-1">
              <Row label={s.expected} value={f.taka(pos.expectedPoisha)} />
              <Row label={s.actual} value={f.taka(actual)} />
              <Row label={s.difference} value={<Diff value={actual - pos.expectedPoisha} long tolerance={tolerance} />} />
              {needsNote && <Row label={s.shortNote} value={<span className="max-w-[14rem] text-right text-sm">{note}</span>} />}
            </dl>
            <p className="text-sm text-slate-600">{s.confirmBody}</p>
            <div className="flex justify-end gap-3">
              <button className="rounded border border-slate-300 px-4 py-2" onClick={() => setConfirming(false)}>
                {c.cancel}
              </button>
              <button
                autoFocus
                disabled={close.isPending}
                className="rounded bg-emerald-700 px-4 py-2 font-semibold text-white disabled:opacity-50"
                onClick={() => close.mutate({ poisha: actual, note })}
              >
                {close.isPending ? s.closing : c.confirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-slate-600">{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  )
}

function PositionCard({
  pos,
  loading,
  error,
}: {
  pos: CashPosition | undefined
  loading: boolean
  error: unknown
}) {
  const s = useStrings(cashStrings)
  const c = useStrings(common)
  const f = useFormat()
  return (
    <section className="space-y-3 rounded-lg bg-white p-5 shadow no-print">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-semibold">{s.positionTitle}</h2>
        {pos && <span className="text-sm text-slate-500">{pos.counterName}</span>}
      </div>
      {loading && <p className="text-slate-500">{c.loading}</p>}
      <ErrorText error={error} />
      {pos && (
        <>
          <p className="text-sm text-slate-600">
            {s.periodFrom}: {isEpoch(pos.periodStart) ? s.sinceOpened : f.dateTime(pos.periodStart)}
            <span className="mx-2">·</span>
            {s.periodNow}: {f.dateTime(new Date())}
          </p>
          <dl className="grid grid-cols-2 gap-3">
            <div className="rounded bg-slate-50 p-3">
              <dt className="text-sm text-slate-600">{s.ticketsSold}</dt>
              <dd className="text-xl font-semibold tabular-nums">{f.num(pos.ticketCount)}</dd>
              <dd className="tabular-nums text-slate-700">{f.taka(pos.salesPoisha)}</dd>
            </div>
            <div className="rounded bg-slate-50 p-3">
              <dt className="text-sm text-slate-600">{s.refundsPaid}</dt>
              <dd className="text-xl font-semibold tabular-nums">{f.num(pos.refundCount)}</dd>
              <dd className="tabular-nums text-slate-700">{f.taka(pos.refundsPoisha)}</dd>
            </div>
          </dl>
          <div className="rounded-lg bg-emerald-50 p-4 text-center">
            <div className="text-sm text-emerald-900">{s.expected}</div>
            <div className={`text-4xl font-bold tabular-nums ${pos.expectedPoisha < 0 ? 'text-red-700' : 'text-emerald-800'}`}>
              {f.taka(pos.expectedPoisha)}
            </div>
          </div>
          <p className="text-xs leading-relaxed text-slate-500">{s.expectedHelp}</p>
          <p className="text-xs text-slate-400">{s.refreshing}</p>
        </>
      )}
    </section>
  )
}

function ReceiptCard({
  closing,
  counterName,
  tolerance,
  onDismiss,
}: {
  closing: CashClosing
  counterName?: string
  tolerance: number
  onDismiss: () => void
}) {
  const s = useStrings(cashStrings)
  const c = useStrings(common)
  const f = useFormat()
  const first = isEpoch(closing.periodStart)
  return (
    <section className="space-y-3 rounded-lg border-2 border-emerald-600 bg-white p-5 shadow">
      <style>{`
        @page { size: 80mm auto; margin: 3mm; }
        @media print {
          body * { visibility: hidden; }
          .cash-receipt, .cash-receipt * { visibility: visible; }
          .cash-receipt { position: absolute; left: 0; top: 0; width: 74mm; font-size: 12px; }
        }
      `}</style>
      <div className="no-print flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-emerald-800">{s.closeDone}</h2>
          <p className="text-sm text-slate-600">{s.newShift}</p>
        </div>
        <div className="flex gap-2">
          <button className="rounded bg-emerald-700 px-4 py-2 font-semibold text-white" onClick={() => window.print()}>
            {c.print}
          </button>
          <button className="rounded border border-slate-300 px-3 py-2" onClick={onDismiss}>
            {s.dismiss}
          </button>
        </div>
      </div>
      <div className="cash-receipt mx-auto max-w-xs rounded bg-slate-50 p-3 font-mono text-sm print:bg-white">
        <div className="text-center font-bold">{s.receiptTitle}</div>
        {counterName && <div className="text-center">{counterName}</div>}
        <hr className="my-2 border-dashed border-slate-400" />
        <div>{s.period}:</div>
        <div className="mb-2">
          {first ? s.firstShift : f.dateTime(closing.periodStart)} {s.until} {f.dateTime(closing.periodEnd)}
        </div>
        <Row label={s.expected} value={f.taka(closing.expectedPoisha)} />
        <Row label={s.actual} value={f.taka(closing.actualPoisha)} />
        <Row label={s.difference} value={<Diff value={closing.differencePoisha} tolerance={tolerance} />} />
        <hr className="my-2 border-dashed border-slate-400" />
        <div>
          {s.closedAt}: {f.dateTime(closing.periodEnd)}
        </div>
      </div>
    </section>
  )
}

function ClosingsTable({ rows, counterId, tolerance }: { rows: CashClosing[]; counterId?: string; tolerance: number }) {
  const s = useStrings(cashStrings)
  const f = useFormat()
  const notes = getClosingNotes()
  const mine = rows
    .filter((r) => !counterId || r.counterId === counterId)
    .sort((a, b) => a.periodEnd.localeCompare(b.periodEnd))
  const supersededBy = new Map(mine.filter((r) => r.supersedesId).map((r) => [r.supersedesId!, r.id]))
  if (mine.length === 0) return <p className="text-slate-500">{s.noClosings}</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b text-slate-600">
          <tr>
            <th className="py-2 pr-3">{s.colPeriod}</th>
            <th className="pr-3 text-right">{s.expected}</th>
            <th className="pr-3 text-right">{s.actual}</th>
            <th className="pr-3 text-right">{s.difference}</th>
            <th>{s.colClosedAt}</th>
          </tr>
        </thead>
        <tbody>
          {mine.map((r) => {
            const replaced = supersededBy.has(r.id)
            return (
              <tr key={r.id} className={`border-b last:border-0 ${replaced ? 'text-slate-400 line-through' : ''}`}>
                <td className="py-2 pr-3">
                  {isEpoch(r.periodStart) ? s.firstShift : f.time(r.periodStart)} {s.until} {f.time(r.periodEnd)}
                  {r.supersedesId && (
                    <div className="text-xs font-medium text-indigo-700 no-underline">{s.correctionOf}</div>
                  )}
                  {replaced && <div className="text-xs font-medium text-indigo-700">{s.corrected}</div>}
                </td>
                <td className="pr-3 text-right tabular-nums">{f.taka(r.expectedPoisha)}</td>
                <td className="pr-3 text-right tabular-nums">{f.taka(r.actualPoisha)}</td>
                <td className="pr-3 text-right tabular-nums">
                  <Diff value={r.differencePoisha} tolerance={tolerance} />
                  {notes[r.id] && <div className="max-w-[14rem] whitespace-normal text-xs font-normal text-slate-600">{s.shortNote}: {notes[r.id]}</div>}
                </td>
                <td className="tabular-nums">{f.dateTime(r.periodEnd)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
