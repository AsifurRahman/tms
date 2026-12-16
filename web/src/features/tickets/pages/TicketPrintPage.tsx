import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { fakeOperatorName } from '../../../api/fake/tenant'
import { useUser } from '../../../auth/AuthProvider'
import { ErrorText } from '../../../components/ErrorText'
import { common } from '../../../i18n/common'
import { useStrings } from '../../../i18n/strings'
import { to } from '../../../routes'
import { TicketReceipt, receiptCss } from '../components/TicketReceipt'
import { useTicketAndTrip } from '../hooks'
import { PrintStyle } from '../components/PrintStyle'
import { ticketsStrings } from '../strings'

const PX_PER_MM = 96 / 25.4

/**
 * /counter/tickets/:ticketId/print?auto=1 : 80mm receipt print view.
 * Page height is set to the measured receipt height (CSS `size: 80mm auto` is not valid CSS, Chrome ignores it),
 * so "Save as PDF" and roll printers get one page exactly as long as the ticket.
 */
export function TicketPrintPage() {
  const s = useStrings(ticketsStrings)
  const c = useStrings(common)
  const { ticketId } = useParams()
  const [params, setParams] = useSearchParams()
  const { ticket, trip } = useTicketAndTrip(ticketId)
  const user = useUser()
  const receiptRef = useRef<HTMLDivElement>(null)
  const [heightMm, setHeightMm] = useState(200)

  const ready = !!ticket.data && !trip.isPending
  const auto = params.get('auto') === '1'

  // measure the printed height (receipt padding stands in for the 3mm page margins)
  useLayoutEffect(() => {
    const el = receiptRef.current
    if (!el) return
    const measure = () => setHeightMm(Math.ceil(el.getBoundingClientRect().height / PX_PER_MM) + 2)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ready])

  // ?auto=1 : print once when data and fonts are ready, then drop the flag so a reload does not print again
  const printed = useRef(false)
  useEffect(() => {
    if (!auto || !ready || printed.current) return
    printed.current = true
    let cancelled = false
    document.fonts.ready.then(() => {
      if (cancelled) return
      requestAnimationFrame(() => {
        window.print()
        setParams(
          (p) => {
            p.delete('auto')
            return p
          },
          { replace: true },
        )
      })
    })
    return () => {
      cancelled = true
      printed.current = false
    }
  }, [auto, ready, setParams])

  const css = `
@page { size: 80mm ${heightMm}mm; margin: 3mm; }
${receiptCss}
@media print {
  html, body, #root, main { margin: 0 !important; padding: 0 !important; min-height: 0 !important; background: #fff !important; }
  #root > div { min-height: 0 !important; }
  .rcpt-stage { padding: 0 !important; display: block !important; }
  .rcpt { width: auto !important; padding: 0 !important; box-shadow: none !important; }
}`

  return (
    <div>
      <PrintStyle css={css} />
      <div className="no-print border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-2 px-3 py-2">
          <button
            autoFocus
            disabled={!ready}
            onClick={() => window.print()}
            className="rounded bg-emerald-700 px-4 py-1.5 font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {s.print} <kbd className="ml-1 rounded bg-white/20 px-1 text-xs">Ctrl+P</kbd>
          </button>
          {ticket.data && (
            <Link
              to={to.trip(ticket.data.tripId, { from: ticket.data.fromSeq, to: ticket.data.toSeq })}
              className="rounded border border-slate-300 px-3 py-1.5 hover:bg-slate-50"
            >
              {s.backToTrip}
            </Link>
          )}
          <Link to={to.counter()} className="rounded border border-slate-300 px-3 py-1.5 hover:bg-slate-50">
            {s.newSale}
          </Link>
          <Link
            to={to.tickets(ticket.data?.ticketNo)}
            className="rounded border border-slate-300 px-3 py-1.5 hover:bg-slate-50"
          >
            {s.findAnother}
          </Link>
          <span className="ml-auto text-xs text-slate-500">{auto && ready ? s.autoPrinting : s.printHint}</span>
        </div>
      </div>

      <div className="rcpt-stage flex justify-center px-3 py-6">
        {ticket.isPending ? (
          <p className="text-slate-500">{c.loading}</p>
        ) : ticket.error ? (
          <ErrorText error={ticket.error} />
        ) : (
          ticket.data && (
            <TicketReceipt ref={receiptRef} ticket={ticket.data} trip={trip.data} operatorName={fakeOperatorName(user.tenantId, 'bn')} />
          )
        )}
      </div>
    </div>
  )
}
