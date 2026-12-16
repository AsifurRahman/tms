import type { Instant, Poisha, Ticket, Uuid } from '../types'

/**
 * Fakes for the tickets feature (find, print, cancel, departure sheet).
 * See src/features/tickets/NOTES.md for the list and the backend gaps behind them.
 */

/** A refund band: applies when minMinutes <= minutes before boarding < maxMinutes (null max = no upper bound). */
export interface FakeRefundBand {
  minMinutes: number
  maxMinutes: number | null
  percent: number
}

/**
 * The tenant's cancellation policy. Values match backend DemoSeeder.insertPolicyBands (same for both demo tenants).
 * Stands in for: GET /api/v1/cancellation-policy (proposed).
 */
export const FAKE_REFUND_BANDS: FakeRefundBand[] = [
  { minMinutes: 1440, maxMinutes: null, percent: 90 },
  { minMinutes: 120, maxMinutes: 1440, percent: 50 },
  { minMinutes: 0, maxMinutes: 120, percent: 0 },
]

export interface FakeRefundQuote {
  ticketId: Uuid
  farePoisha: Poisha
  /** whole minutes before the boarding stop's departure (negative = already left) */
  minutesBeforeBoarding: number
  /** false when the bus has left the boarding stop (backend answers TRIP_DEPARTED) */
  cancellable: boolean
  band: FakeRefundBand | null
  percent: number
  amountPoisha: Poisha
  quotedAt: Instant
}

/**
 * Client-side refund quote, same arithmetic as backend booking/RefundPolicy.refundFor:
 * minutes truncated, first matching band, amount floored to whole taka (multiple of 100 poisha).
 * Stands in for: GET /api/v1/tickets/{id}/refund-quote (proposed; design spec "Small backend additions").
 */
export function fakeRefundQuote(ticket: Ticket, now: Date = new Date()): FakeRefundQuote {
  const ms = new Date(ticket.boardingDepartsAt).getTime() - now.getTime()
  const minutes = Math.trunc(ms / 60_000)
  const cancellable = ms > 0
  const band =
    FAKE_REFUND_BANDS.find((b) => minutes >= b.minMinutes && (b.maxMinutes === null || minutes < b.maxMinutes)) ?? null
  const percent = cancellable && band ? band.percent : 0
  const amount = Math.floor((ticket.farePoisha * percent) / 100)
  return {
    ticketId: ticket.id,
    farePoisha: ticket.farePoisha,
    minutesBeforeBoarding: minutes,
    cancellable,
    band: cancellable ? band : null,
    percent,
    amountPoisha: Math.floor(amount / 100) * 100,
    quotedAt: now.toISOString(),
  }
}

/**
 * Ticket number prefix of each operator (tenant.ticket_prefix in DemoSeeder), so the counterman can type just "12".
 * Stands in for: GET /api/v1/me (proposed: operator name + ticket prefix).
 */
const TICKET_PREFIX: Record<Uuid, string> = {
  '00000000-0000-0000-0000-00000000d001': 'DP',
  '00000000-0000-0000-0000-00000000d002': 'TP',
}

/** Stands in for: GET /api/v1/me (proposed). */
export function fakeTicketPrefix(tenantId: Uuid): string | null {
  return TICKET_PREFIX[tenantId] ?? null
}
