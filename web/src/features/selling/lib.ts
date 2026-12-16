import { fromBanglaDigits } from '../../api/format'
import type { StopInfo, TripDetail } from '../../api/types'

/** Stop name in the current language. */
export const stopName = (s: StopInfo, lang: 'bn' | 'en') => (lang === 'bn' ? s.nameBn : s.name)

/** Route stop seq of my counter (matched by stop name), or null if my counter is not on this route. */
export function myStopSeq(trip: TripDetail, counterStopName: string | null): number | null {
  if (!counterStopName) return null
  const s = trip.stops.find((x) => x.name.toLowerCase() === counterStopName.toLowerCase())
  return s ? s.seq : null
}

/** Default segment: my counter's stop (else first stop) -> last stop. */
export function defaultSegment(trip: TripDetail, counterStopName: string | null): { from: number; to: number } {
  const seqs = trip.stops.map((s) => s.seq).sort((a, b) => a - b)
  const last = seqs[seqs.length - 1]
  let from = myStopSeq(trip, counterStopName) ?? seqs[0]
  if (from >= last) from = seqs[0]
  return { from, to: last }
}

/** "a1", "A 1", "এ১" -> "A1" (Bangla digits accepted). */
export function normaliseSeatNo(input: string): string {
  return fromBanglaDigits(input).replace(/\s+/g, '').toUpperCase()
}

/** Phone typed with Bangla or ASCII digits, spaces/dashes, optional +88. Returns "" when empty, null when invalid. */
export function normalisePhone(input: string): string | null {
  let d = fromBanglaDigits(input).replace(/[\s\-()]/g, '')
  if (d === '') return ''
  if (d.startsWith('+88')) d = d.slice(3)
  else if (d.startsWith('88') && d.length === 13) d = d.slice(2)
  return /^01\d{9}$/.test(d) ? d : null
}

/** mm:ss for a countdown in ms. */
export function mmss(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
