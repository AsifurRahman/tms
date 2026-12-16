import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { cancelTicket } from '../../../api/endpoints'
import { isApiError } from '../../../api/errors'
import { FAKE_REFUND_BANDS, fakeRefundQuote, type FakeRefundQuote } from '../../../api/fake/tickets'
import type { Refund, Ticket } from '../../../api/types'
import { DemoBadge } from '../../../components/DemoBadge'
import { ErrorText } from '../../../components/ErrorText'
import { common } from '../../../i18n/common'
import { useStrings } from '../../../i18n/strings'
import { useFormat } from '../../../i18n/useFormat'
import { useInvalidateAfterCancel, useNow } from '../hooks'
import { bandRule } from '../lib'
import { ticketsStrings } from '../strings'

const REASON_MAX = 200

/** Refund quote (client-side fake) -> optional reason -> confirm -> real cancel; shows the real refund. */
export function CancelPanel({ ticket, onClose, onDone }: { ticket: Ticket; onClose: () => void; onDone: (r: Refund, quotedPoisha: number) => void }) {
  const s = useStrings(ticketsStrings)
  const c = useStrings(common)
  const f = useFormat()
  const now = useNow(15_000)
  const invalidate = useInvalidateAfterCancel()
  const [reason, setReason] = useState('')

  const quote = fakeRefundQuote(ticket, now)
  const alreadyCancelled = ticket.status === 'CANCELLED'

  const cancel = useMutation({
    mutationFn: (_q: FakeRefundQuote) => cancelTicket(ticket.id, reason.trim() ? { reason: reason.trim() } : {}),
    onSuccess: (r, q) => {
      invalidate(ticket)
      onDone(r, q.amountPoisha)
    },
    onError: (e) => {
      if (isApiError(e, 'ALREADY_CANCELLED') || isApiError(e, 'TRIP_DEPARTED')) invalidate(ticket)
    },
  })

  const left = quote.minutesBeforeBoarding
  const timeLeft =
    left >= 60 ? s.hoursMinutes(f.num(Math.floor(left / 60)), f.num(left % 60)) : s.minutesOnly(f.num(Math.max(left, 0)))

  return (
    <section className="mt-4 rounded-lg border-2 border-red-200 bg-white p-4 shadow-sm">
      <h2 className="text-lg font-semibold text-red-800">{s.cancelHeading}</h2>

      {alreadyCancelled ? null : !quote.cancellable ? (
        <p className="mt-3 rounded bg-amber-50 px-3 py-2 text-amber-800">{s.departedNoCancel}</p>
      ) : (
        <>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <div>
              <div className="text-sm text-slate-500">{s.timeLeft}</div>
              <div className="text-xl font-semibold">{timeLeft}</div>
              <div className="mt-3 text-sm text-slate-500">
                {s.policy} <DemoBadge />
              </div>
              <ul className="mt-1 space-y-1 text-sm">
                {FAKE_REFUND_BANDS.map((b) => {
                  const on = quote.band === b
                  return (
                    <li
                      key={b.minMinutes}
                      className={`flex justify-between gap-3 rounded px-2 py-1 ${on ? 'bg-emerald-50 font-semibold text-emerald-900 ring-1 ring-emerald-300' : 'text-slate-600'}`}
                    >
                      <span>{bandRule(b, s, f.digits)}</span>
                      <span>
                        {s.bandRefund(f.percent(b.percent))}
                        {on && <span className="ml-2 text-xs font-normal">← {s.bandApplies}</span>}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <dl className="space-y-1">
                <div className="flex justify-between">
                  <dt className="text-slate-600">{s.fare}</dt>
                  <dd>{f.taka(quote.farePoisha)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">{s.keptByOperator}</dt>
                  <dd>{f.taka(quote.farePoisha - quote.amountPoisha)}</dd>
                </div>
                <div className="flex items-baseline justify-between border-t border-slate-200 pt-2">
                  <dt className="font-semibold">
                    {s.refundToGive} ({f.percent(quote.percent)}) <DemoBadge />
                  </dt>
                  <dd className="text-2xl font-bold text-emerald-800">{f.taka(quote.amountPoisha)}</dd>
                </div>
              </dl>
              <p className="mt-2 text-xs text-slate-500">
                {s.roundedNote} {s.quoteNote}
              </p>
            </div>
          </div>

          <label className="mt-4 block">
            <span className="text-sm text-slate-600">{s.reason}</span>
            <textarea
              value={reason}
              maxLength={REASON_MAX}
              rows={2}
              onChange={(e) => setReason(e.target.value)}
              placeholder={s.reasonPlaceholder}
              className="mt-1 w-full rounded border border-slate-300 px-3 py-2 focus:border-emerald-600 focus:outline-none"
            />
            <span className="block text-right text-xs text-slate-400">
              {f.num(reason.length)}/{f.num(REASON_MAX)}
            </span>
          </label>
        </>
      )}

      <ErrorText error={cancel.error} className="mt-3" />

      <div className="mt-3 flex gap-2">
        {quote.cancellable && !alreadyCancelled && (
          <button
            disabled={cancel.isPending || cancel.isSuccess}
            onClick={() => cancel.mutate(quote)}
            className="rounded bg-red-700 px-4 py-2 font-semibold text-white hover:bg-red-800 disabled:opacity-50"
          >
            {cancel.isPending ? s.cancelling : s.confirmCancel}
          </button>
        )}
        <button onClick={onClose} className="rounded border border-slate-300 px-4 py-2 hover:bg-slate-50">
          {quote.cancellable && !alreadyCancelled ? s.keepTicket : c.close}
        </button>
      </div>
    </section>
  )
}

/** Result after a successful cancel: the real refund from the server, and a note if it differs from the estimate. */
export function RefundResult({ refund, quotedPoisha }: { refund: Refund; quotedPoisha: number | null }) {
  const s = useStrings(ticketsStrings)
  const f = useFormat()
  return (
    <section className="mt-4 rounded-lg border-2 border-emerald-300 bg-emerald-50 p-4">
      <h2 className="text-lg font-semibold text-emerald-900">✓ {s.cancelDone}</h2>
      <p className="mt-2 text-2xl font-bold text-emerald-900">{s.refundPaid(f.taka(refund.amountPoisha), f.percent(refund.percent))}</p>
      <p className="mt-1 text-sm text-emerald-800">{s.cashNote}</p>
      {quotedPoisha !== null && quotedPoisha !== refund.amountPoisha && (
        <p className="mt-2 rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">{s.refundDiffers(f.taka(quotedPoisha))}</p>
      )}
    </section>
  )
}
