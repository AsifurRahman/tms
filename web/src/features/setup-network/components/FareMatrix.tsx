import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { COACH_TYPES, saveFares, type CoachType, type FareCell, type FarePeriod, type SetupFare, type SetupRoute } from '../../../api/fake/setup'
import { common } from '../../../i18n/common'
import { useI18n } from '../../../i18n/I18nProvider'
import { useStrings } from '../../../i18n/strings'
import { useFormat } from '../../../i18n/useFormat'
import {
  Button,
  Modal,
  NumberField,
  SelectField,
  SetupErrorText,
  SetupSection,
  setupSharedStrings,
  useCanEditSetup,
  useSetupMutation,
} from '../../setup-shared'
import { networkExtraStrings } from '../extraStrings'
import { setupNetworkStrings } from '../strings'
import { asciiDigits, parseTaka, stopName, takaInput } from '../util'


const cellKey = (from: number, to: number) => `${from}-${to}`

/** amount * (1 + percent/100), rounded to whole taka or to the nearest 10 taka. */
function scaleFare(amountPoisha: number, percent: number, round10: boolean): number {
  const v = Math.round(amountPoisha * (1 + percent / 100))
  return Math.max(0, round10 ? Math.round(v / 1000) * 1000 : Math.round(v / 100) * 100)
}

/**
 * Editable fare matrix for one route + coach type. Rows = boarding stop (seq), columns = dropping stop.
 * Only from < to cells exist. Empty = not sold. Arrow keys move, Enter saves, Esc undoes the cell.
 */
export function FareMatrix({
  route,
  busType,
  period,
  fares,
  onDirtyChange,
}: {
  route: SetupRoute
  busType: CoachType
  /** the special period being edited, null = normal fares */
  period: FarePeriod | null
  /** all fares of the route (every coach type, normal and period) */
  fares: SetupFare[]
  onDirtyChange: (dirty: boolean) => void
}) {
  const s = useStrings(setupNetworkStrings)
  const x = useStrings(networkExtraStrings)
  const k = useStrings(setupSharedStrings)
  const c = useStrings(common)
  const f = useFormat()
  const { lang } = useI18n()
  const canEdit = useCanEditSetup()
  const periodId = period?.id ?? null
  const stops = route.stops
  const n = stops.length

  const original = useMemo(() => {
    const m = new Map<string, number>()
    for (const x of fares) if (x.busType === busType && (x.periodId ?? null) === periodId) m.set(cellKey(x.fromSeq, x.toSeq), x.amountPoisha)
    return m
  }, [fares, busType, periodId])
  /** normal fares of this coach type (greyed placeholder in a period matrix) */
  const normal = useMemo(() => {
    const m = new Map<string, number>()
    for (const x of fares) if (x.busType === busType && (x.periodId ?? null) === null) m.set(cellKey(x.fromSeq, x.toSeq), x.amountPoisha)
    return m
  }, [fares, busType])

  const [draft, setDraft] = useState<Record<string, string>>(() => {
    const d: Record<string, string> = {}
    for (const [key, v] of original) d[key] = takaInput(v)
    return d
  })
  const [savedFlash, setSavedFlash] = useState(false)
  const [copyOpen, setCopyOpen] = useState(false)
  const inputs = useRef(new Map<string, HTMLInputElement>())

  const save = useSetupMutation((cells: FareCell[]) => saveFares(route.id, busType, cells, periodId))

  // ---------- derived state ----------
  const segments: [number, number][] = []
  for (let i = 1; i < n; i++) for (let j = i + 1; j <= n; j++) segments.push([i, j])

  const value = (i: number, j: number): number | null => {
    const v = parseTaka(draft[cellKey(i, j)] ?? '')
    return v !== null && Number.isNaN(v) ? null : v
  }
  /** what a buyer pays: this table's fare, or (in a period) the normal fare when the cell is empty */
  const eff = (i: number, j: number): number | null => value(i, j) ?? (period ? (normal.get(cellKey(i, j)) ?? null) : null)
  const invalid = new Set(segments.map(([i, j]) => cellKey(i, j)).filter((key) => Number.isNaN(parseTaka(draft[key] ?? ''))))
  const changed = new Set(
    segments
      .map(([i, j]) => cellKey(i, j))
      .filter((key) => {
        const v = parseTaka(draft[key] ?? '')
        const o = original.get(key) ?? null
        return Number.isNaN(v) || v !== o
      }),
  )
  const dirty = changed.size > 0
  const pricedCount = segments.filter(([i, j]) => value(i, j) !== null).length

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange])
  useEffect(() => () => onDirtyChange(false), [onDirtyChange])

  // Sanity: a longer segment cheaper than a shorter one inside it.
  const sanity = useMemo(() => {
    const out: { long: [number, number]; short: [number, number] }[] = []
    for (const [i, j] of segments) {
      const fl = eff(i, j)
      if (fl === null) continue
      let worst: [number, number] | null = null
      let worstFare = fl
      for (let a = i; a < j; a++)
        for (let b = a + 1; b <= j; b++) {
          if (a === i && b === j) continue
          const fs = eff(a, b)
          if (fs !== null && fs > worstFare) {
            worst = [a, b]
            worstFare = fs
          }
        }
      if (worst) out.push({ long: [i, j], short: worst })
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, n])
  const sanityCells = new Set(sanity.map((x) => cellKey(...x.long)))

  // ---------- actions ----------
  const doSave = () => {
    if (invalid.size > 0 || save.isPending) return
    const cells: FareCell[] = segments
      .map(([i, j]) => ({ fromSeq: i, toSeq: j, amountPoisha: value(i, j) }))
      .filter((x) => x.amountPoisha !== null)
    setSavedFlash(false)
    save.mutate(cells, { onSuccess: () => setSavedFlash(true) })
  }
  const discard = () => {
    const d: Record<string, string> = {}
    for (const [key, v] of original) d[key] = takaInput(v)
    setDraft(d)
    save.reset()
  }
  const setCell = (key: string, v: string) => {
    setSavedFlash(false)
    setDraft((d) => ({ ...d, [key]: asciiDigits(v).replace(/[^\d.]/g, '') }))
  }

  const focusCell = (i: number, j: number) => {
    const el = inputs.current.get(cellKey(i, j))
    if (el) {
      el.focus()
      el.select()
      return true
    }
    return false
  }
  const onKey = (e: KeyboardEvent<HTMLInputElement>, i: number, j: number) => {
    const el = e.currentTarget
    const atStart = el.selectionStart === 0 && el.selectionEnd === 0
    const atEnd = el.selectionStart === el.value.length && el.selectionEnd === el.value.length
    const allSelected = el.selectionStart === 0 && el.selectionEnd === el.value.length
    if (e.key === 'Enter') {
      e.preventDefault()
      doSave()
    } else if (e.key === 'Escape') {
      const o = original.get(cellKey(i, j))
      setCell(cellKey(i, j), o === undefined ? '' : takaInput(o))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      focusCell(i - 1, j)
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      focusCell(i + 1, j)
    } else if (e.key === 'ArrowLeft' && (atStart || allSelected)) {
      if (focusCell(i, j - 1)) e.preventDefault()
    } else if (e.key === 'ArrowRight' && (atEnd || allSelected)) {
      if (focusCell(i, j + 1)) e.preventDefault()
    }
  }

  const copySources: CopySource[] = [
    ...(period ? [{ value: 'normal', label: x.normalSource(k[`busType_${busType}`]), fares: fares.filter((y) => y.busType === busType && (y.periodId ?? null) === null), percent: 30 }] : []),
    ...COACH_TYPES.filter((t) => t !== busType).flatMap((t) => {
      const list = fares.filter((y) => y.busType === t && (y.periodId ?? null) === periodId)
      const rank = COACH_TYPES.indexOf(busType) - COACH_TYPES.indexOf(t)
      return [{ value: t, label: period ? x.periodSource(k[`busType_${t}`], lang === 'bn' ? period.nameBn : period.name) : k[`busType_${t}`], fares: list, percent: rank > 0 ? 40 : -30 }]
    }),
  ]

  const applyCopy = (src: SetupFare[], percent: number, round10: boolean) => {
    const d: Record<string, string> = {}
    for (const x of src) {
      d[cellKey(x.fromSeq, x.toSeq)] = takaInput(scaleFare(x.amountPoisha, percent, round10))
    }
    setDraft(d)
    setSavedFlash(false)
    setCopyOpen(false)
  }

  const label = (seq: number) => stopName(stops[seq - 1], lang)
  const segLabel = ([a, b]: [number, number]) => `${label(a)} → ${label(b)}`
  const taka = (i: number, j: number) => f.taka(eff(i, j) ?? 0)

  return (
    <SetupSection
      title={`${s.matrixTitle} · ${k[`busType_${busType}`]} · ${period ? (lang === 'bn' ? period.nameBn : period.name) : x.normalFares}`}
      actions={
        canEdit ? (
          <Button variant="secondary" size="sm" onClick={() => setCopyOpen(true)}>
            ⧉ {period ? x.pctOfNormal : s.copyFrom}
          </Button>
        ) : undefined
      }
    >
      {period && <p className="mb-2 rounded bg-amber-50 px-3 py-2 text-sm text-amber-900">{x.periodNote}</p>}
      <p className="text-sm text-slate-600">{s.matrixHint}</p>
      <p className="mb-3 text-xs text-slate-500">⌨ {s.keyboardHint}</p>
      {!route.active && (
        <p className="mb-3 rounded bg-slate-100 px-3 py-1.5 text-sm text-slate-600">
          {lang === 'bn' ? 'এই রুট এখন বন্ধ।' : 'This route is inactive.'}
        </p>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50">
              <th className="sticky left-0 z-10 min-w-36 border-b border-r border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs font-medium text-slate-500">
                {s.fromTo}
              </th>
              {stops.slice(1).map((st) => (
                <th key={st.seq} className="min-w-28 border-b border-slate-200 px-2 py-2 text-center font-medium text-slate-700">
                  <span className="block">{stopName(st, lang)}</span>
                  <span className="block text-xs font-normal text-slate-400">{f.num(st.seq)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {stops.slice(0, -1).map((from) => (
              <tr key={from.seq}>
                <th className="sticky left-0 z-10 border-r border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-left font-medium text-slate-700">
                  <span className="mr-1 text-xs font-normal text-slate-400">{f.num(from.seq)}</span>
                  {stopName(from, lang)}
                </th>
                {stops.slice(1).map((toStop) => {
                  const i = from.seq
                  const j = toStop.seq
                  if (j <= i) return <td key={j} className="border-b border-slate-100 bg-slate-100/70" />
                  const key = cellKey(i, j)
                  const isChanged = changed.has(key)
                  const isInvalid = invalid.has(key)
                  const isOdd = sanityCells.has(key)
                  return (
                    <td key={j} className={`relative border-b border-slate-100 p-1 ${isChanged ? 'bg-amber-50' : ''}`}>
                      <input
                        ref={(el) => {
                          if (el) inputs.current.set(key, el)
                          else inputs.current.delete(key)
                        }}
                        inputMode="decimal"
                        aria-label={segLabel([i, j])}
                        title={isInvalid ? s.errFare : isOdd ? s.sanityCell : period && normal.has(key) && !draft[key] ? `${segLabel([i, j])} — ${x.usesNormal}` : segLabel([i, j])}
                        value={draft[key] ?? ''}
                        disabled={!canEdit}
                        placeholder={period && normal.has(key) ? takaInput(normal.get(key)!) : s.notSold}
                        onChange={(e) => setCell(key, e.target.value)}
                        onKeyDown={(e) => onKey(e, i, j)}
                        onFocus={(e) => e.currentTarget.select()}
                        className={`w-full min-w-24 rounded border px-2 py-1.5 text-right tabular-nums ${period ? 'placeholder:text-slate-400' : 'placeholder:text-xs placeholder:italic placeholder:text-slate-300'} focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                          isInvalid
                            ? 'border-red-500 bg-red-50'
                            : isChanged
                              ? 'border-amber-400 bg-amber-50 font-semibold'
                              : 'border-slate-200 bg-white'
                        }`}
                      />
                      {isOdd && !isInvalid && (
                        <span className="pointer-events-none absolute left-1.5 top-1.5 text-xs text-orange-500" aria-hidden>
                          ▲
                        </span>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {sanity.length > 0 && (
        <div className="mt-3 rounded border border-orange-200 bg-orange-50 px-3 py-2 text-sm text-orange-900">
          <p className="font-semibold">▲ {s.sanityTitle}</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {sanity.map((x) => (
              <li key={cellKey(...x.long)}>
                {s.sanityItem(segLabel(x.long), taka(...x.long), segLabel(x.short), taka(...x.short))}
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="mt-3 rounded bg-sky-50 px-3 py-2 text-sm text-sky-900">ℹ {x.soldKeepNote}</p>
      <div className="sticky bottom-0 mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 bg-white pt-3">
        {canEdit && (
          <>
            <Button onClick={doSave} disabled={!dirty || invalid.size > 0 || save.isPending}>
              {save.isPending ? k.saving : s.saveFares}
            </Button>
            <Button variant="secondary" onClick={discard} disabled={!dirty || save.isPending}>
              {s.discardFares}
            </Button>
          </>
        )}
        <span className="text-sm text-slate-600">{s.priced(f.num(pricedCount), f.num(segments.length))}</span>
        {dirty && <span className="text-sm text-amber-700">● {s.changedCount(f.num(changed.size))}</span>}
        {invalid.size > 0 && <span className="text-sm text-red-700">{s.invalidCells(f.num(invalid.size))}</span>}
        {savedFlash && !dirty && <span className="text-sm text-emerald-700">✓ {s.faresSaved}</span>}
      </div>
      <SetupErrorText error={save.error} className="mt-2" />

      {copyOpen && (
        <CopyDialog
          sources={copySources}
          route={route}
          onApply={applyCopy}
          onClose={() => setCopyOpen(false)}
          closeLabel={c.cancel}
        />
      )}
    </SetupSection>
  )
}

interface CopySource {
  value: string
  label: string
  fares: SetupFare[]
  /** suggested +x% */
  percent: number
}

/** "Copy from another table +x%" (another coach type, or the normal fares when editing a period). Fills the draft only; the user still saves. */
function CopyDialog({
  sources,
  route,
  onApply,
  onClose,
  closeLabel,
}: {
  sources: CopySource[]
  route: SetupRoute
  onApply: (src: SetupFare[], percent: number, round10: boolean) => void
  onClose: () => void
  closeLabel: string
}) {
  const s = useStrings(setupNetworkStrings)
  const f = useFormat()
  const { lang } = useI18n()
  const [source, setSource] = useState(sources[0].value)
  const [percent, setPercent] = useState<number | null>(sources[0].percent)
  const [round10, setRound10] = useState(true)

  const cur = sources.find((x) => x.value === source) ?? sources[0]
  const src = cur.fares
  const sample = src.find((x) => x.fromSeq === 1 && x.toSeq === route.stops.length) ?? src[0]
  const p = percent ?? 0
  const convert = (amount: number) => scaleFare(amount, p, round10)

  return (
    <Modal
      title={s.copyTitle}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {closeLabel}
          </Button>
          <Button disabled={src.length === 0} onClick={() => onApply(src, p, round10)}>
            {s.copyApply}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <SelectField
          label={s.copySource}
          value={source}
          onChange={(v) => {
            setSource(v)
            const next = sources.find((x) => x.value === v)
            if (next) setPercent(next.percent)
          }}
          options={sources.map((x) => ({ value: x.value, label: x.label }))}
        />
        <NumberField label={s.copyPercent} hint={s.copyPercentHint} value={percent} onChange={setPercent} step={5} suffix="%" />
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={round10} onChange={(e) => setRound10(e.target.checked)} className="h-4 w-4 accent-emerald-700" />
          {s.copyRound}
        </label>
        {src.length === 0 ? (
          <p className="rounded bg-slate-100 px-3 py-2 text-sm text-slate-600">{s.copyEmpty}</p>
        ) : (
          sample && (
            <p className="rounded bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
              {stopName(route.stops[sample.fromSeq - 1], lang)} → {stopName(route.stops[sample.toSeq - 1], lang)}:{' '}
              {s.copyPreview(f.taka(sample.amountPoisha), f.taka(convert(sample.amountPoisha)))}
            </p>
          )
        )}
        <p className="text-xs text-slate-500">{s.copyNote}</p>
      </div>
    </Modal>
  )
}
