import type { Instant, LocalDate, Poisha } from './types'

/**
 * Pure formatting helpers. In components prefer useFormat() (src/i18n/useFormat.ts),
 * which applies the current language and the Bangla-numeral setting.
 */

export const DHAKA_TZ = 'Asia/Dhaka'

const BN_DIGITS = '০১২৩৪৫৬৭৮৯'

/** Replace ASCII digits with Bangla digits. */
export function toBanglaDigits(s: string): string {
  return s.replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)])
}
/** Replace Bangla digits with ASCII digits (for parsing user input). */
export function fromBanglaDigits(s: string): string {
  return s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)))
}

/** Poisha -> taka number (may have fraction). */
export const poishaToTaka = (p: Poisha): number => p / 100
/** Taka (user input, may be "1,200.50" or Bangla digits) -> poisha (integer). NaN if not a number. */
export function takaToPoisha(input: string | number): number {
  const n = typeof input === 'number' ? input : Number(fromBanglaDigits(input).replace(/[,\s৳]/g, ''))
  return Number.isFinite(n) ? Math.round(n * 100) : NaN
}

/** "৳1,200" (no decimals when whole taka, else 2). Negative -> "-৳50". ASCII digits. */
export function formatTaka(poisha: Poisha): string {
  const taka = Math.abs(poisha) / 100
  const whole = Number.isInteger(taka)
  const s = taka.toLocaleString('en-IN', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })
  return `${poisha < 0 ? '-' : ''}৳${s}`
}

function parts(instant: Instant | Date): Record<string, string> {
  const d = typeof instant === 'string' ? new Date(instant) : instant
  const out: Record<string, string> = {}
  for (const p of new Intl.DateTimeFormat('en-GB', {
    timeZone: DHAKA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(d))
    out[p.type] = p.value
  return out
}

/** "08:30 PM" in Dhaka. ASCII. */
export function formatTimeDhaka(instant: Instant | Date): string {
  const p = parts(instant)
  return `${p.hour}:${p.minute} ${(p.dayPeriod ?? '').toUpperCase()}`
}
/** "16/12/2026" in Dhaka. ASCII. */
export function formatDateDhaka(instant: Instant | Date): string {
  const p = parts(instant)
  return `${p.day}/${p.month}/${p.year}`
}
/** "16/12/2026 08:30 PM" in Dhaka. ASCII. */
export function formatDateTimeDhaka(instant: Instant | Date): string {
  return `${formatDateDhaka(instant)} ${formatTimeDhaka(instant)}`
}

/** Today's Dhaka date as "YYYY-MM-DD" (for ?date= params, e.g. cash closings). */
export function todayDhaka(now: Date = new Date()): LocalDate {
  return new Intl.DateTimeFormat('en-CA', { timeZone: DHAKA_TZ }).format(now)
}
