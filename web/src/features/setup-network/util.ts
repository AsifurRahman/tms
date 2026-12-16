import type { FarePeriod, SetupRoute } from '../../api/fake/setup'

/** Small helpers shared by the routes and fares pages. */

/** Active periods (other than `p` itself) whose dates overlap p's dates. Both must be active to count. */
export function overlappingPeriods(
  all: FarePeriod[],
  p: { id?: string; from: string; to: string; active: boolean },
): FarePeriod[] {
  if (!p.active || !p.from || !p.to) return []
  return all.filter((o) => o.active && o.id !== p.id && o.from <= p.to && p.from <= o.to)
}

/** Today in the browser's local date as "YYYY-MM-DD". */
export function todayIso(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
/** 330 -> "5:30" (ASCII digits; pass through f.digits for display). */
export function hmm(minutes: number): string {
  const m = Math.max(0, Math.round(minutes))
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
}

/** "07:00" + 150 min -> { time: "09:30", dayOffset: 0 } */
export function addToClock(start: string, minutes: number): { time: string; dayOffset: number } {
  const [h, m] = start.split(':').map(Number)
  const total = (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0) + minutes
  const inDay = ((total % 1440) + 1440) % 1440
  return {
    time: `${String(Math.floor(inDay / 60)).padStart(2, '0')}:${String(inDay % 60).padStart(2, '0')}`,
    dayOffset: Math.floor(total / 1440),
  }
}

const BN_DIGITS = '০১২৩৪৫৬৭৮৯'

/** Accept Bangla digits typed on a Bangla keyboard: "৩৫০" -> "350". */
export function asciiDigits(s: string): string {
  return s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)))
}

/** "350" / "350.50" -> poisha; "" -> null; anything else -> NaN. */
export function parseTaka(s: string): number | null {
  const t = asciiDigits(s).trim().replace(/,/g, '')
  if (t === '') return null
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return NaN
  return Math.round(Number(t) * 100)
}

/** poisha -> "350" / "350.5" for an input box. */
export function takaInput(poisha: number): string {
  return String(poisha / 100)
}

export function routeName(r: Pick<SetupRoute, 'name' | 'nameBn'>, lang: 'bn' | 'en'): string {
  return (lang === 'bn' ? r.nameBn : r.name) || r.name || r.nameBn
}

export function stopName(s: { name: string; nameBn: string }, lang: 'bn' | 'en'): string {
  return (lang === 'bn' ? s.nameBn : s.name) || s.name || s.nameBn
}
