import { forwardRef } from 'react'
import { FAKE_REFUND_BANDS } from '../../../api/fake/tickets'
import type { Ticket, TripDetail } from '../../../api/types'
import { DemoBadge } from '../../../components/DemoBadge'
import { bandsForPaper, counterBn, paperFmt as p, stopBn } from '../lib'
import { paperBn as t } from '../strings'

/**
 * CSS for the 80mm receipt. mm/pt units only; black on white (thermal printers have no grey).
 * Printable width = 80mm roll - 2 x 3mm page margin = 74mm. On screen the paper is shown 80mm wide with 3mm padding.
 */
export const receiptCss = `
.rcpt { width: 80mm; padding: 3mm; box-sizing: border-box; background: #fff; color: #000;
  font-size: 9pt; line-height: 1.3; overflow-wrap: anywhere; }
.rcpt * { color: #000; }
.rcpt .c { text-align: center; }
.rcpt .op { font-size: 13pt; font-weight: 700; line-height: 1.2; }
.rcpt .sub { font-size: 8pt; }
.rcpt .hr { border-top: 0.3mm dashed #000; margin: 1.8mm 0; }
.rcpt .hr2 { border-top: 0.5mm solid #000; margin: 1.8mm 0; }
.rcpt .tno { font-size: 15pt; font-weight: 700; font-family: ui-monospace, Consolas, monospace; letter-spacing: 0.2mm; }
.rcpt .lbl { font-size: 7.5pt; }
.rcpt .route { display: flex; align-items: center; justify-content: space-between; gap: 1.5mm; }
.rcpt .route .stop { font-size: 12pt; font-weight: 700; line-height: 1.15; }
.rcpt .route .arrow { font-size: 12pt; }
.rcpt .row { display: flex; justify-content: space-between; gap: 2mm; }
.rcpt .row > :last-child { text-align: right; }
.rcpt .seatbox { border: 0.6mm solid #000; border-radius: 1.5mm; padding: 0.8mm 2mm; text-align: center; min-width: 20mm; }
.rcpt .seat { font-size: 22pt; font-weight: 700; line-height: 1.05; font-family: ui-monospace, Consolas, monospace; }
.rcpt .fare { font-size: 13pt; font-weight: 700; }
.rcpt .void { border: 0.8mm solid #000; text-align: center; font-size: 16pt; font-weight: 700; margin: 1.5mm 0; padding: 0.5mm 0; }
.rcpt .foot { font-size: 7.5pt; line-height: 1.35; }
.rcpt .foot p { margin: 0 0 0.8mm; }
`

interface Props {
  ticket: Ticket
  trip: TripDetail | undefined
  operatorName: string
}

/** The 80mm passenger ticket. Always Bangla. */
export const TicketReceipt = forwardRef<HTMLDivElement, Props>(function TicketReceipt({ ticket, trip, operatorName }, ref) {
  const cancelled = ticket.status === 'CANCELLED'
  const counter = counterBn(ticket.counterName)
  return (
    <div ref={ref} className="rcpt shadow-lg print:shadow-none">
      <div className="c op">
        {operatorName}
        <DemoBadge />
      </div>
      <div className="c sub">{t.ticket}</div>
      <div className="hr2" />

      <div className="c">
        <div className="lbl">{t.ticketNo}</div>
        <div className="tno">{ticket.ticketNo}</div>
      </div>
      {cancelled && <div className="void">{t.cancelled}</div>}
      <div className="hr" />

      <div className="route">
        <div>
          <div className="lbl">{t.from}</div>
          <div className="stop">{stopBn(trip?.stops, ticket.boardingStop)}</div>
        </div>
        <div className="arrow">→</div>
        <div style={{ textAlign: 'right' }}>
          <div className="lbl">{t.to}</div>
          <div className="stop">{stopBn(trip?.stops, ticket.droppingStop)}</div>
        </div>
      </div>
      <div className="hr" />

      <div className="row" style={{ alignItems: 'center' }}>
        <div>
          <div>
            <span className="lbl">{t.date}: </span>
            <b>{p.date(ticket.boardingDepartsAt)}</b> ({p.weekday(ticket.boardingDepartsAt)})
          </div>
          <div>
            <span className="lbl">{t.time}: </span>
            <b style={{ fontSize: '11pt' }}>{p.time(ticket.boardingDepartsAt)}</b>
          </div>
          {trip && (
            <>
              <div>
                <span className="lbl">{t.coach}: </span>
                {t[`busType_${trip.bus.busType}`]}
              </div>
              <div>
                <span className="lbl">{t.bus}: </span>
                {trip.bus.registrationNo}
              </div>
            </>
          )}
        </div>
        <div className="seatbox">
          <div className="lbl">{t.seat}</div>
          <div className="seat">{ticket.seatNo}</div>
        </div>
      </div>
      <div className="hr" />

      <div>
        <span className="lbl">{t.passenger}: </span>
        <b>{ticket.passengerName}</b>
      </div>
      {ticket.passengerPhone && (
        <div>
          <span className="lbl">{t.phone}: </span>
          {ticket.passengerPhone}
        </div>
      )}
      <div className="row" style={{ alignItems: 'baseline', marginTop: '1mm' }}>
        <span>{t.fare}</span>
        <span className="fare">{p.taka(ticket.farePoisha)}</span>
      </div>
      <div className="hr" />

      <div className="foot">
        <div className="row">
          <span>
            {t.soldAt}: {p.dateTime(ticket.soldAt)}
          </span>
        </div>
        {counter && (
          <div>
            {t.counter}: {counter}
          </div>
        )}
      </div>
      <div className="hr" />
      <div className="foot">
        <p>• {t.arriveEarly}</p>
        <p>
          • {t.cancelTerms(bandsForPaper(FAKE_REFUND_BANDS))}
          <DemoBadge />
        </p>
        <p>• {t.keepTicket}</p>
        <p className="c" style={{ marginTop: '1.5mm', fontWeight: 600 }}>
          {t.thanks}
        </p>
      </div>
    </div>
  )
})
