import { useMemo } from 'react'
import { isApiError } from '../api/errors'
import {
  formatDateDhaka,
  formatDateTimeDhaka,
  formatTaka,
  formatTimeDhaka,
  toBanglaDigits,
} from '../api/format'
import type { Instant, Poisha } from '../api/types'
import { errorStrings } from './common'
import { useI18n } from './I18nProvider'

/**
 * Formatting bound to the current language + Bangla-digit setting. Use in every component that shows
 * numbers, money or times:  const f = useFormat();  f.taka(t.farePoisha); f.time(trip.departsAt)
 */
export function useFormat() {
  const { lang, bnDigits } = useI18n()
  return useMemo(() => {
    const digits = (s: string) => (lang === 'bn' && bnDigits ? toBanglaDigits(s) : s)
    const ampm = (s: string) => (lang === 'bn' ? s.replace('AM', 'এএম').replace('PM', 'পিএম') : s)
    return {
      /** apply digit setting to any string */
      digits,
      num: (n: number) => digits(n.toLocaleString('en-IN')),
      /** poisha -> "৳1,200" */
      taka: (p: Poisha) => digits(formatTaka(p)),
      /** Dhaka time "08:30 PM" */
      time: (i: Instant | Date) => digits(ampm(formatTimeDhaka(i))),
      /** Dhaka date "16/12/2026" */
      date: (i: Instant | Date) => digits(formatDateDhaka(i)),
      dateTime: (i: Instant | Date) => digits(ampm(formatDateTimeDhaka(i))),
      percent: (n: number) => digits(`${Math.round(n)}%`),
    }
  }, [lang, bnDigits])
}

export type Format = ReturnType<typeof useFormat>

/**
 * Friendly, localized message for any thrown error (ApiError mapped by code).
 * Usage: const errText = useErrorMessage();  {error && <p>{errText(error)}</p>}
 */
export function useErrorMessage() {
  const { lang } = useI18n()
  return (e: unknown): string => {
    const dict = errorStrings[lang]
    if (isApiError(e)) return (dict as Record<string, string>)[e.code] ?? e.message ?? dict.UNKNOWN
    return dict.UNKNOWN
  }
}
