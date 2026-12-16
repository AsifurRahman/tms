import { FAKE_COUNTERS } from '../../api/fake/tenant'
import type { FakeRefundBand } from '../../api/fake/tickets'
import {
  DHAKA_TZ,
  formatDateDhaka,
  formatDateTimeDhaka,
  formatTaka,
  formatTimeDhaka,
  fromBanglaDigits,
  toBanglaDigits,
} from '../../api/format'
import type { BusType, Instant, Poisha, StopInfo, TripDetail } from '../../api/types'

/**
 * Normalize what the counterman typed into a backend ticket number ("PREFIX-000123").
 * Accepts lower case, Bangla digits, spaces, a missing dash, missing leading zeros, and digits only (adds `prefix`).
 */
export function normalizeTicketNo(raw: string, prefix: string | null): string {
  const s = fromBanglaDigits(raw).toUpperCase().replace(/[\s_]+/g, '').replace(/[–—]/g, '-')
  let m = s.match(/^([A-Z]{1,4})-?(\d{1,6})$/)
  if (m) return `${m[1]}-${m[2].padStart(6, '0')}`
  m = s.match(/^(\d{1,6})$/)
  if (m && prefix) return `${prefix}-${m[1].padStart(6, '0')}`
  return s
}

/** Bangla stop name for an English stop name, via the trip's stops (real data). Falls back to the English name. */
export function stopBn(stops: StopInfo[] | undefined, name: string): string {
  return stops?.find((st) => st.name === name)?.nameBn ?? name
}

/** Bangla counter name for the English one on tickets/sheets. Uses the shared fake counter list; falls back to as-is. */
export function counterBn(name: string | null | undefined): string | null {
  if (!name) return null
  return FAKE_COUNTERS.find((c) => c.name === name)?.nameBn ?? name
}

/** Formatting for paper: always Bangla words and Bangla digits for dates, times and money. */
export const paperFmt = {
  digits: toBanglaDigits,
  taka: (p: Poisha) => toBanglaDigits(formatTaka(p)),
  time: (i: Instant) => toBanglaDigits(formatTimeDhaka(i).replace('AM', 'এএম').replace('PM', 'পিএম')),
  date: (i: Instant) => toBanglaDigits(formatDateDhaka(i)),
  dateTime: (i: Instant) => toBanglaDigits(formatDateTimeDhaka(i).replace('AM', 'এএম').replace('PM', 'পিএম')),
  weekday: (i: Instant) => new Intl.DateTimeFormat('bn-BD', { timeZone: DHAKA_TZ, weekday: 'long' }).format(new Date(i)),
}

/** Hours for band edges (bands are in minutes; demo bands are whole hours). */
export const bandHours = (minutes: number) => (minutes % 60 === 0 ? String(minutes / 60) : (minutes / 60).toFixed(1))

/** Text for one band, e.g. "24 h or more before". */
export function bandRule(
  b: FakeRefundBand,
  s: {
    bandAtLeast: (h: string) => string
    bandBetween: (a: string, b: string) => string
    bandUnder: (h: string) => string
  },
  digits: (x: string) => string,
): string {
  if (b.maxMinutes === null) return s.bandAtLeast(digits(bandHours(b.minMinutes)))
  if (b.minMinutes === 0) return s.bandUnder(digits(bandHours(b.maxMinutes)))
  return s.bandBetween(digits(bandHours(b.minMinutes)), digits(bandHours(b.maxMinutes)))
}

/** "২৪ ঘণ্টা বা তার আগে ৯০%, ২-২৪ ঘণ্টা ৫০%, ২ ঘণ্টার কম ০%" for the ticket footer. */
export function bandsForPaper(bands: FakeRefundBand[]): string {
  const d = toBanglaDigits
  return bands
    .map((b) => {
      const p = d(`${b.percent}%`)
      if (b.maxMinutes === null) return `${d(bandHours(b.minMinutes))} ঘণ্টা বা তার আগে ${p} ফেরত`
      if (b.minMinutes === 0) return `${d(bandHours(b.maxMinutes))} ঘণ্টার কম আগে ${b.percent ? `${p} ফেরত` : 'ফেরত নেই'}`
      return `${d(bandHours(b.minMinutes))}-${d(bandHours(b.maxMinutes))} ঘণ্টা আগে ${p} ফেরত`
    })
    .join(', ')
}


/** Coach type in the UI language. */
export const busTypeLabel = (b: BusType, lang: 'bn' | 'en') =>
  lang === 'bn' ? (b === 'AC' ? 'এসি' : 'নন-এসি') : b === 'AC' ? 'AC' : 'Non-AC'

/** Route as first stop - last stop (Bangla from the trip's stops), else the backend route name. */
export function routeLabel(trip: TripDetail, lang: 'bn' | 'en'): string {
  const st = trip.stops
  if (lang !== 'bn' || st.length < 2) return trip.routeName
  return `${st[0].nameBn} – ${st[st.length - 1].nameBn}`
}
