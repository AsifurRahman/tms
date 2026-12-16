import type { DayOfWeek } from '../../../api/fake/setup'
import { useStrings } from '../../../i18n/strings'
import { setupSharedStrings } from '../../setup-shared'
import { setupFleetStrings } from '../strings'

/** Bangladeshi week order: Saturday first, Friday (weekend) last. ISO numbers: 1 = Mon .. 7 = Sun. */
const BD_WEEK: DayOfWeek[] = [6, 7, 1, 2, 3, 4, 5]
const ALL: DayOfWeek[] = [1, 2, 3, 4, 5, 6, 7]

/** Toggle chips for days of week, with "every day / all but Friday / none" shortcuts. */
export function DayChips({ value, onChange, error }: { value: DayOfWeek[]; onChange: (v: DayOfWeek[]) => void; error?: string | null }) {
  const k = useStrings(setupSharedStrings)
  const s = useStrings(setupFleetStrings)
  const has = (d: DayOfWeek) => value.includes(d)
  const toggle = (d: DayOfWeek) => onChange(has(d) ? value.filter((x) => x !== d) : [...value, d].sort((a, b) => a - b))
  return (
    <div>
      <span className="text-sm text-slate-700">
        {s.days}
        <span className="ml-0.5 text-red-600">*</span>
      </span>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {BD_WEEK.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={has(d)}
            onClick={() => toggle(d)}
            className={`min-w-[3.25rem] rounded-full border px-3 py-1.5 text-sm transition ${
              has(d) ? 'border-emerald-700 bg-emerald-700 font-semibold text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-emerald-400'
            }`}
          >
            {k[`day${d}`]}
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-3 text-xs">
        <button type="button" className="text-emerald-700 hover:underline" onClick={() => onChange(ALL)}>
          {s.everyDay}
        </button>
        <button type="button" className="text-emerald-700 hover:underline" onClick={() => onChange([1, 2, 3, 4, 6, 7])}>
          {s.weekdaysOnly}
        </button>
        <button type="button" className="text-emerald-700 hover:underline" onClick={() => onChange([])}>
          {s.clearDays}
        </button>
      </div>
      {error && <span className="mt-1 block text-xs text-red-700">{error}</span>}
    </div>
  )
}

/** Compact read-only days: "প্রতিদিন" or the 7 small chips with the chosen ones highlighted. */
export function DaysSummary({ days }: { days: DayOfWeek[] }) {
  const k = useStrings(setupSharedStrings)
  const s = useStrings(setupFleetStrings)
  if (days.length === 7) return <span className="rounded bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">{s.everyDay}</span>
  return (
    <span className="inline-flex flex-wrap gap-0.5">
      {BD_WEEK.map((d) => (
        <span
          key={d}
          className={`rounded px-1 py-0.5 text-[11px] ${days.includes(d) ? 'bg-emerald-100 font-semibold text-emerald-800' : 'text-slate-300'}`}
        >
          {k[`day${d}`]}
        </span>
      ))}
    </span>
  )
}
