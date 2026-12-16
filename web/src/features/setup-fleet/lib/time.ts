import { useMemo } from 'react'
import type { SetupRoute } from '../../../api/fake/setup'
import { useI18n } from '../../../i18n/I18nProvider'
import { useStrings } from '../../../i18n/strings'
import { useFormat } from '../../../i18n/useFormat'
import { setupFleetStrings } from '../strings'

/** "HH:mm" -> minutes after midnight. */
export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

/** Total travel minutes of a route (minutesFromOrigin of the last stop). */
export function routeMinutes(route: SetupRoute | undefined): number {
  const stops = route?.stops ?? []
  return stops[stops.length - 1]?.minutesFromOrigin ?? 0
}

/**
 * Clock / duration formatting for wall-clock minutes (schedules have no date).
 * bn: "সকাল ৭:০০", "রাত ১০:৩০"; en: "7:00 AM". Minutes past 24h get "+1 day".
 */
export function useClock() {
  const { lang } = useI18n()
  const f = useFormat()
  const s = useStrings(setupFleetStrings)
  return useMemo(() => {
    const clock = (min: number, showNextDay = true): string => {
      const dayOffset = Math.floor(min / 1440)
      const m = ((min % 1440) + 1440) % 1440
      const h24 = Math.floor(m / 60)
      const mm = String(m % 60).padStart(2, '0')
      const h12 = h24 % 12 === 0 ? 12 : h24 % 12
      let text: string
      if (lang === 'bn') {
        const period =
          h24 >= 4 && h24 < 6
            ? s.period_dawn
            : h24 >= 6 && h24 < 12
              ? s.period_morning
              : h24 >= 12 && h24 < 15
                ? s.period_noon
                : h24 >= 15 && h24 < 18
                  ? s.period_afternoon
                  : h24 >= 18 && h24 < 20
                    ? s.period_evening
                    : s.period_night
        text = `${period} ${f.digits(`${h12}:${mm}`)}`
      } else {
        text = `${h12}:${mm} ${h24 < 12 ? 'AM' : 'PM'}`
      }
      return showNextDay && dayOffset > 0 ? `${text} (${s.nextDay})` : text
    }
    const duration = (min: number) => s.hours(f.digits(String(Math.floor(min / 60))), f.digits(String(min % 60)))
    return { clock, hhmm: (t: string) => clock(toMinutes(t)), duration }
  }, [lang, f, s])
}
