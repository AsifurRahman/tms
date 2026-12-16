import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { fareFor, type CoachType, type SetupRoute } from '../../../api/fake/setup'
import { useI18n } from '../../../i18n/I18nProvider'
import { useStrings } from '../../../i18n/strings'
import { useFormat } from '../../../i18n/useFormat'
import { Field, FormGrid, SelectField, SetupSection, setupSharedStrings } from '../../setup-shared'
import { networkExtraStrings } from '../extraStrings'
import { stopName, todayIso } from '../util'

/** Quick checker: which fare applies for a segment, coach type and travel date (calls fareFor). */
export function FareChecker({ route, coachType }: { route: SetupRoute; coachType: CoachType }) {
  const x = useStrings(networkExtraStrings)
  const k = useStrings(setupSharedStrings)
  const f = useFormat()
  const { lang } = useI18n()
  const n = route.stops.length
  const [date, setDate] = useState(todayIso())
  const [from, setFrom] = useState(1)
  const [to, setTo] = useState(n)
  const fromSeq = Math.min(from, n - 1)
  const toSeq = Math.max(Math.min(to, n), fromSeq + 1)

  const res = useQuery({
    queryKey: ['setup', 'fareFor', route.id, coachType, fromSeq, toSeq, date],
    queryFn: () => fareFor(route.id, coachType, fromSeq, toSeq, date),
    enabled: !!date,
  })
  const opts = route.stops.map((st) => ({ value: String(st.seq), label: stopName(st, lang) }))
  const type = k[`busType_${coachType}`]
  const r = res.data

  return (
    <SetupSection title={x.checkerTitle}>
      <p className="mb-3 text-sm text-slate-600">{x.checkerDesc}</p>
      <FormGrid cols={3}>
        <Field label={x.checkerDate}>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 tabular-nums focus:border-emerald-600 focus:outline-none"
          />
        </Field>
        <SelectField label={x.checkerFrom} value={String(fromSeq)} onChange={(v) => setFrom(Number(v))} options={opts.slice(0, -1)} />
        <SelectField label={x.checkerTo} value={String(toSeq)} onChange={(v) => setTo(Number(v))} options={opts.slice(fromSeq)} />
      </FormGrid>
      {r && (
        <p
          className={`mt-3 rounded px-3 py-2 text-sm ${
            r.source === 'PERIOD' ? 'bg-amber-50 text-amber-900' : r.source === 'NORMAL' ? 'bg-emerald-50 text-emerald-900' : 'bg-slate-100 text-slate-600'
          }`}
        >
          {r.source === 'NONE' ? (
            x.checkerNone
          ) : (
            <>
              <span className="text-lg font-semibold tabular-nums">{f.taka(r.amountPoisha ?? 0)}</span>{' '}
              {r.source === 'PERIOD' && r.period
                ? x.checkerPeriod(type, lang === 'bn' ? r.period.nameBn : r.period.name, f.taka(r.normalPoisha ?? 0))
                : x.checkerNormal(type)}
            </>
          )}
        </p>
      )}
    </SetupSection>
  )
}
