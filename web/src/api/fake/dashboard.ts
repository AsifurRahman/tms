import { formatTaka } from '../format'
import type { DepartureSheet, Instant, TripDetail, Uuid } from '../types'

/**
 * Fakes for the owner dashboard. Everything here is DERIVED from real departure-sheet lines; only the
 * parts the backend does not expose (SMS log, ticket numbers on sheet lines, send times) are invented.
 */

export interface FakeSms {
  /** stable key: tripId/seat/fromStop */
  key: string
  phoneMasked: string
  ticketNo: string
  seatNo: string
  tripId: Uuid
  /** body like the real TicketSmsListener builds it */
  body: string
  sentAt: Instant
  status: 'SENT'
}

const PREFIX: Record<Uuid, string> = {
  '00000000-0000-0000-0000-00000000d001': 'DP',
  '00000000-0000-0000-0000-00000000d002': 'TP',
}

/** "01712345678" -> "017•••••678" */
export function maskPhone(phone: string): string {
  const p = phone.replace(/\D/g, '')
  if (p.length < 7) return phone
  return `${p.slice(0, 3)}${'•'.repeat(Math.max(1, p.length - 6))}${p.slice(-3)}`
}

/** First time this browser saw each sold line; stands in for sms_log.created_at. */
const firstSeen = new Map<string, number>()
let seeded = false

const WHEN = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Dhaka',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

/**
 * Ticket SMS the backend sent today (it only logs them, in sms_log, with no read endpoint).
 * Built from the real departure-sheet lines that have a phone; ticket numbers and send times are invented
 * (departure-sheet lines carry neither ticket number nor sold time).
 * Stands in for: GET /api/v1/sms?date=YYYY-MM-DD (proposed: rows of sms_log -> phone, body, status, ticketNo, createdAt).
 */
export function fakeSentSms(
  tenantId: Uuid,
  operatorName: string,
  sheets: DepartureSheet[],
  tripDetails: Record<Uuid, TripDetail | undefined>,
  now: number = Date.now(),
): FakeSms[] {
  const prefix = PREFIX[tenantId] ?? 'TK'
  const out: FakeSms[] = []
  const keyOf = (tripId: Uuid, seatNo: string, boarding: string) => `${tripId}/${seatNo}/${boarding}`
  if (!seeded && sheets.length > 0) {
    // lines already there on first load get plausible earlier send times, a few minutes apart
    const keys = sheets.flatMap((sh) =>
      sh.lines.filter((l) => l.passengerPhone).map((l) => keyOf(sh.tripId, l.seatNo, l.boardingStop)),
    )
    keys.forEach((k, i) => firstSeen.set(k, now - (keys.length - i) * 7 * 60_000))
    seeded = true
  }
  let n = 0
  for (const sheet of sheets) {
    const detail = tripDetails[sheet.tripId]
    for (const line of sheet.lines) {
      n++
      if (!line.passengerPhone) continue
      const key = keyOf(sheet.tripId, line.seatNo, line.boardingStop)
      if (!firstSeen.has(key)) firstSeen.set(key, now)
      const stop = (name: string) => detail?.stops.find((s) => s.name === name)
      const from = stop(line.boardingStop)
      const to = stop(line.droppingStop)
      const when = WHEN.format(new Date(from?.departsAt ?? sheet.departsAt)).replace(',', '').replace(/\s?([ap])m/i, (_, x) => ` ${x.toUpperCase()}M`)
      const ticketNo = `${prefix}-${String(1000 + n).padStart(6, '0')}`
      out.push({
        key,
        phoneMasked: maskPhone(line.passengerPhone),
        ticketNo,
        seatNo: line.seatNo,
        tripId: sheet.tripId,
        body: `টিকিট ${ticketNo}: ${from?.nameBn ?? line.boardingStop} থেকে ${to?.nameBn ?? line.droppingStop}, আসন ${line.seatNo}, ${when}, ভাড়া ${formatTaka(line.farePoisha)}। ${operatorName}`,
        sentAt: new Date(firstSeen.get(key)!).toISOString(),
        status: 'SENT',
      })
    }
  }
  return out.sort((a, b) => b.sentAt.localeCompare(a.sentAt))
}

// ---------- shortfall notes on cash closings (owner decision 17) ----------

const NOTES_KEY = 'tms.fake.closingNotes'

/**
 * Reason a counterman gives when a closing is short by more than the tolerance (setup policy). The backend closing has
 * no note column, so the note lives in this browser only.
 * Stands in for: POST /api/v1/cash/closings {actualPoisha, note} and CashClosing.note (proposed).
 */
export function getClosingNotes(): Record<Uuid, string> {
  try {
    return JSON.parse(localStorage.getItem(NOTES_KEY) ?? '{}') as Record<Uuid, string>
  } catch {
    return {}
  }
}

export function saveClosingNote(closingId: Uuid, note: string): void {
  localStorage.setItem(NOTES_KEY, JSON.stringify({ ...getClosingNotes(), [closingId]: note }))
}
