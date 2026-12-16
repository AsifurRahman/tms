import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import {
  createRoute,
  deleteRoute,
  isSetupError,
  setRouteActive,
  updateRoute,
  type RouteInput,
  type SetupRoute,
} from '../../../api/fake/setup'
import { useI18n } from '../../../i18n/I18nProvider'
import { useStrings } from '../../../i18n/strings'
import { useFormat } from '../../../i18n/useFormat'
import { to } from '../../../routes'
import {
  Button,
  ConfirmDialog,
  FormGrid,
  SetupErrorText,
  SetupSection,
  TextField,
  TimeField,
  ToggleField,
  setupSharedStrings,
  useFieldError,
  useSetupMutation,
} from '../../setup-shared'
import { setupNetworkStrings } from '../strings'
import { addToClock, asciiDigits, hmm, routeName, stopName } from '../util'

interface DraftStop {
  key: string
  name: string
  nameBn: string
  /** text in the minutes box */
  minutes: string
}

interface Draft {
  name: string
  nameBn: string
  active: boolean
  stops: DraftStop[]
}

let keySeq = 0
const nextKey = () => `s${++keySeq}`

function toDraft(r?: SetupRoute): Draft {
  if (!r)
    return {
      name: '',
      nameBn: '',
      active: true,
      stops: [
        { key: nextKey(), name: '', nameBn: '', minutes: '0' },
        { key: nextKey(), name: '', nameBn: '', minutes: '' },
      ],
    }
  return {
    name: r.name,
    nameBn: r.nameBn,
    active: r.active,
    stops: r.stops.map((x) => ({ key: nextKey(), name: x.name, nameBn: x.nameBn, minutes: String(x.minutesFromOrigin) })),
  }
}

/** Comparable shape (ignores row keys and whitespace). */
function signature(d: Draft): string {
  return JSON.stringify([
    d.name.trim(),
    d.nameBn.trim(),
    // (draft.active only matters for a new route)
    d.active,
    d.stops.map((x) => [x.name.trim(), x.nameBn.trim(), asciiDigits(x.minutes).trim()]),
  ])
}

function stopsSignature(d: Draft): string {
  return JSON.stringify(d.stops.map((x) => x.name.trim().toLowerCase()))
}

function parseMinutes(v: string): number | null {
  const t = asciiDigits(v).trim()
  return /^\d+$/.test(t) ? Number(t) : null
}

const cellInput =
  'w-full rounded border border-slate-300 bg-white px-2 py-1.5 focus:border-emerald-600 focus:outline-none'

/**
 * Create / edit one route: names, active, ordered stops with minutes from origin, example timeline.
 * Parent remounts it (key) per route; it reports unsaved changes through onDirtyChange.
 */
export function RouteEditor({
  route,
  stopNames,
  scheduleCount,
  onDirtyChange,
  onSaved,
  onClose,
  onDeleted,
}: {
  route?: SetupRoute
  stopNames: { name: string; nameBn: string }[]
  scheduleCount: number
  onDirtyChange: (dirty: boolean) => void
  onSaved: (id: string) => void
  onClose: () => void
  onDeleted?: () => void
}) {
  const s = useStrings(setupNetworkStrings)
  const k = useStrings(setupSharedStrings)
  const f = useFormat()
  const { lang } = useI18n()
  const isNew = !route

  const [draft, setDraft] = useState<Draft>(() => toDraft(route))
  const [base, setBase] = useState<Draft>(() => toDraft(route))
  const [submitted, setSubmitted] = useState(false)
  const [savedFlash, setSavedFlash] = useState(false)
  const [departAt, setDepartAt] = useState('07:00')
  const [confirm, setConfirm] = useState<'delete' | 'deactivate' | null>(null)
  const topRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  const dirty = signature(draft) !== signature(base)
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange])
  useEffect(() => () => onDirtyChange(false), [onDirtyChange])

  const save = useSetupMutation((input: RouteInput) => (route ? updateRoute(route.id, input) : createRoute(input)))
  const activeMut = useSetupMutation((active: boolean) => setRouteActive(route!.id, active))
  const del = useSetupMutation(() => deleteRoute(route!.id))
  const fe = useFieldError(save.error)

  const byName = useMemo(() => new Map(stopNames.map((x) => [x.name.toLowerCase(), x])), [stopNames])
  const byNameBn = useMemo(() => new Map(stopNames.map((x) => [x.nameBn, x])), [stopNames])

  // ---------- validation (live for times, after first submit for names) ----------
  const rowErrors = draft.stops.map((st, i) => {
    const errs: { name?: string; minutes?: string } = {}
    if (submitted && (!st.name.trim() || !st.nameBn.trim())) errs.name = s.errStopName
    const dupIdx = draft.stops.findIndex((o) => o.name.trim() && o.name.trim().toLowerCase() === st.name.trim().toLowerCase())
    if (st.name.trim() && dupIdx !== i) errs.name = s.errStopDup
    const m = parseMinutes(st.minutes)
    if (i === 0) {
      if (m !== 0 && (submitted || st.minutes.trim() !== '')) errs.minutes = s.errFirstZero
    } else if (m === null) {
      if (submitted || st.minutes.trim() !== '') errs.minutes = s.errMinutes
    } else {
      const prev = draft.stops
        .slice(0, i)
        .map((p) => parseMinutes(p.minutes))
        .reverse()
        .find((p) => p !== null)
      if (prev !== undefined && prev !== null && m <= prev) errs.minutes = s.errMinutesIncrease(f.num(prev))
    }
    const serverName = fe(`stops.${i}.name`)
    const serverMin = fe(`stops.${i}.minutesFromOrigin`)
    if (serverName && !errs.name) errs.name = serverName
    if (serverMin && !errs.minutes) errs.minutes = serverMin
    return errs
  })
  const nameError = submitted && !draft.name.trim() ? s.errName : fe('name')
  const nameBnError = submitted && !draft.nameBn.trim() ? s.errName : null
  const hasErrors =
    rowErrors.some((e) => e.name || e.minutes) ||
    !draft.name.trim() ||
    !draft.nameBn.trim() ||
    draft.stops.some((x) => !x.name.trim() || !x.nameBn.trim() || parseMinutes(x.minutes) === null)

  // ---------- editing ----------
  const setStop = (i: number, patch: Partial<DraftStop>) =>
    setDraft((d) => ({ ...d, stops: d.stops.map((x, j) => (j === i ? { ...x, ...patch } : x)) }))

  const onStopName = (i: number, v: string) => {
    const known = byName.get(v.trim().toLowerCase())
    const cur = draft.stops[i]
    setStop(i, known && !cur.nameBn.trim() ? { name: known.name, nameBn: known.nameBn } : { name: v })
  }
  const onStopNameBn = (i: number, v: string) => {
    const known = byNameBn.get(v.trim())
    const cur = draft.stops[i]
    setStop(i, known && !cur.name.trim() ? { name: known.name, nameBn: known.nameBn } : { nameBn: v })
  }
  const move = (i: number, dir: -1 | 1) =>
    setDraft((d) => {
      const stops = [...d.stops]
      const j = i + dir
      if (j < 0 || j >= stops.length) return d
      ;[stops[i], stops[j]] = [stops[j], stops[i]]
      return { ...d, stops }
    })
  const remove = (i: number) => setDraft((d) => ({ ...d, stops: d.stops.filter((_, j) => j !== i) }))
  const addStop = () => setDraft((d) => ({ ...d, stops: [...d.stops, { key: nextKey(), name: '', nameBn: '', minutes: '' }] }))

  const suggestName = () => {
    const first = draft.stops[0]
    const last = draft.stops[draft.stops.length - 1]
    if (!first || !last) return
    setDraft((d) => ({
      ...d,
      name: first.name && last.name ? `${first.name.trim()} - ${last.name.trim()}` : d.name,
      nameBn: first.nameBn && last.nameBn ? `${first.nameBn.trim()} - ${last.nameBn.trim()}` : d.nameBn,
    }))
  }

  const submit = () => {
    setSubmitted(true)
    setSavedFlash(false)
    if (hasErrors) return
    const input: RouteInput = {
      name: draft.name.trim(),
      nameBn: draft.nameBn.trim(),
      // existing routes change "active" only through the activate/deactivate buttons
      active: route ? route.active : draft.active,
      stops: draft.stops.map((x, i) => ({
        seq: i + 1,
        name: x.name.trim(),
        nameBn: x.nameBn.trim(),
        minutesFromOrigin: parseMinutes(x.minutes) ?? 0,
      })),
    }
    save.mutate(input, {
      onSuccess: (saved) => {
        setBase(draft)
        setSubmitted(false)
        setSavedFlash(true)
        onDirtyChange(false)
        onSaved(saved.id)
      },
    })
  }

  const discard = () => {
    setDraft(base)
    setSubmitted(false)
    save.reset()
  }

  // ---------- derived display ----------
  const minutesList = draft.stops.map((x) => parseMinutes(x.minutes))
  const timeline = draft.stops
    .map((x, i) => ({ stop: x, m: minutesList[i] }))
    .filter((x): x is { stop: DraftStop; m: number } => x.m !== null && !!(x.stop.name.trim() || x.stop.nameBn.trim()))
  const stopsChanged = !isNew && stopsSignature(draft) !== stopsSignature(base)
  const title = isNew ? s.newRouteTitle : s.editRouteTitle(routeName(route, lang))

  return (
    <div ref={topRef} className="scroll-mt-4">
      <SetupSection
        title={title}
        actions={
          <div className="flex flex-wrap gap-2">
            {!isNew && (
              <>
                <Link to={to.setupFares(route.id)} className="rounded px-2 py-1 text-sm text-emerald-700 hover:bg-emerald-50">
                  {s.editFares} →
                </Link>
                {route.active ? (
                  <Button variant="secondary" size="sm" onClick={() => setConfirm('deactivate')}>
                    {s.deactivate}
                  </Button>
                ) : (
                  <Button variant="secondary" size="sm" disabled={activeMut.isPending} onClick={() => activeMut.mutate(true)}>
                    {s.activate}
                  </Button>
                )}
                <Button variant="ghost" size="sm" className="!text-red-700 hover:!bg-red-50" onClick={() => setConfirm('delete')}>
                  {s.deleteRoute}
                </Button>
              </>
            )}
            <Button variant="ghost" size="sm" onClick={onClose} aria-label="close">
              ✕
            </Button>
          </div>
        }
      >
        <div className="space-y-5">
          <SetupErrorText error={activeMut.error ?? del.error} />

          {!isNew && scheduleCount > 0 && stopsChanged && (
            <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <p className="font-semibold">⚠ {s.inUseWarnTitle}</p>
              <p>{s.inUseWarnBody(f.num(scheduleCount))}</p>
            </div>
          )}
          {stopsChanged && (
            <p className="rounded bg-sky-50 px-3 py-2 text-sm text-sky-900">ℹ {s.fareShiftWarn}</p>
          )}

          <FormGrid cols={2}>
            <TextField
              label={s.nameBn}
              hint={s.nameBnHint}
              required
              value={draft.nameBn}
              error={nameBnError}
              onChange={(v) => setDraft((d) => ({ ...d, nameBn: v }))}
            />
            <TextField
              label={s.nameEn}
              hint={s.nameEnHint}
              required
              value={draft.name}
              error={nameError}
              onChange={(v) => setDraft((d) => ({ ...d, name: v }))}
            />
          </FormGrid>
          <div className="flex flex-wrap items-center gap-4">
            <Button variant="ghost" size="sm" onClick={suggestName}>
              ↺ {s.suggestName}
            </Button>
            {isNew && (
              <ToggleField label={s.activeLabel} value={draft.active} onChange={(v) => setDraft((d) => ({ ...d, active: v }))} />
            )}
          </div>

          {/* ---------- stops ---------- */}
          <div>
            <h3 className="font-semibold">{s.stopsTitle}</h3>
            <p className="mb-2 text-sm text-slate-500">{s.stopsHint}</p>
            <datalist id="setup-stop-names-en">
              {stopNames.map((x) => (
                <option key={x.name} value={x.name}>
                  {x.nameBn}
                </option>
              ))}
            </datalist>
            <datalist id="setup-stop-names-bn">
              {stopNames.map((x) => (
                <option key={x.name} value={x.nameBn}>
                  {x.name}
                </option>
              ))}
            </datalist>
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="w-10 px-2 py-2 text-center font-medium">{s.colSeq}</th>
                    <th className="px-2 py-2 text-left font-medium">{s.colStopBn}</th>
                    <th className="px-2 py-2 text-left font-medium">{s.colStopEn}</th>
                    <th className="w-32 px-2 py-2 text-left font-medium">{s.colMinutes}</th>
                    <th className="w-24 px-2 py-2 text-right font-medium">{s.colRunning}</th>
                    <th className="w-28 px-2 py-2 text-right font-medium">{s.colLeg}</th>
                    <th className="w-28 px-2 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {draft.stops.map((st, i) => {
                    const e = rowErrors[i]
                    const m = minutesList[i]
                    const prev = i > 0 ? minutesList[i - 1] : null
                    return (
                      <tr key={st.key} className="align-top">
                        <td className="px-2 py-2 text-center">
                          <span
                            className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                              i === 0 || i === draft.stops.length - 1 ? 'bg-emerald-700 text-white' : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {f.num(i + 1)}
                          </span>
                        </td>
                        <td className="px-2 py-2">
                          <input
                            list="setup-stop-names-bn"
                            value={st.nameBn}
                            placeholder="ঢাকা"
                            title={s.existingStopHint}
                            onChange={(ev) => onStopNameBn(i, ev.target.value)}
                            className={`${cellInput} ${e.name ? 'border-red-400' : ''}`}
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            list="setup-stop-names-en"
                            value={st.name}
                            placeholder="Dhaka"
                            title={s.existingStopHint}
                            onChange={(ev) => onStopName(i, ev.target.value)}
                            className={`${cellInput} ${e.name ? 'border-red-400' : ''}`}
                          />
                          {e.name && <span className="mt-1 block text-xs text-red-700">{e.name}</span>}
                        </td>
                        <td className="px-2 py-2">
                          <span className="flex items-center gap-1">
                            <input
                              inputMode="numeric"
                              value={i === 0 ? '0' : st.minutes}
                              disabled={i === 0}
                              onChange={(ev) => setStop(i, { minutes: asciiDigits(ev.target.value).replace(/[^\d]/g, '') })}
                              className={`${cellInput} tabular-nums disabled:bg-slate-100 ${e.minutes ? 'border-red-400' : ''}`}
                            />
                            <span className="text-xs text-slate-500">{s.minutesShort}</span>
                          </span>
                          {e.minutes && <span className="mt-1 block text-xs text-red-700">{e.minutes}</span>}
                        </td>
                        <td className="px-2 py-2 pt-3.5 text-right tabular-nums text-slate-700">
                          {m !== null ? f.digits(hmm(m)) : '—'}
                        </td>
                        <td className="px-2 py-2 pt-3.5 text-right tabular-nums text-slate-500">
                          {i === 0 ? s.origin : m !== null && prev !== null && m > prev ? `+${f.digits(hmm(m - prev))}` : '—'}
                        </td>
                        <td className="whitespace-nowrap px-2 py-2 text-right">
                          <IconBtn label={s.moveUp} disabled={i === 0} onClick={() => move(i, -1)}>
                            ↑
                          </IconBtn>
                          <IconBtn label={s.moveDown} disabled={i === draft.stops.length - 1} onClick={() => move(i, 1)}>
                            ↓
                          </IconBtn>
                          <IconBtn label={s.removeStop} danger disabled={draft.stops.length <= 2} onClick={() => remove(i)}>
                            ✕
                          </IconBtn>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <Button variant="secondary" size="sm" onClick={addStop}>
                {s.addStop}
              </Button>
              {isSetupError(save.error) && save.error.field === 'stops' && (
                <span className="text-sm text-red-700">{s.errMinStops}</span>
              )}
            </div>
          </div>

          {/* ---------- example timeline ---------- */}
          {timeline.length >= 2 && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="mb-2 flex flex-wrap items-end gap-3">
                <h3 className="flex-1 font-semibold">{s.timelineTitle}</h3>
                <TimeField label={s.timelineDeparts} value={departAt} onChange={(v) => setDepartAt(v || '07:00')} className="w-40" />
              </div>
              <ol className="flex flex-wrap items-center gap-x-1 gap-y-2 text-sm">
                {timeline.map(({ stop, m }, i) => {
                  const t = addToClock(departAt, m)
                  return (
                    <li key={stop.key} className="flex items-center gap-1">
                      {i > 0 && <span className="px-1 text-slate-400">→</span>}
                      <span className="rounded border border-slate-200 bg-white px-2 py-1">
                        <span className="font-medium">{stopName(stop, lang)}</span>{' '}
                        <span className="tabular-nums text-emerald-800">{f.digits(t.time)}</span>
                        {t.dayOffset > 0 && (
                          <span className="ml-1 rounded bg-amber-100 px-1 text-xs text-amber-800">{s.nextDay(f.num(t.dayOffset))}</span>
                        )}
                      </span>
                    </li>
                  )
                })}
              </ol>
              <p className="mt-2 text-xs text-slate-500">{s.timelineHint}</p>
            </div>
          )}

          {/* ---------- footer ---------- */}
          <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
            <Button onClick={submit} disabled={save.isPending || (!dirty && !isNew)}>
              {save.isPending ? k.saving : isNew ? s.createRoute : s.saveRoute}
            </Button>
            {dirty && !isNew && (
              <Button variant="secondary" onClick={discard}>
                {s.discard}
              </Button>
            )}
            {dirty && <span className="text-sm text-amber-700">● {s.unsaved}</span>}
            {submitted && hasErrors && <span className="text-sm text-red-700">{s.fixErrors}</span>}
            {savedFlash && !dirty && <span className="text-sm text-emerald-700">✓ {s.savedRoute}</span>}
          </div>
          {save.error && !(isSetupError(save.error) && save.error.field) ? <SetupErrorText error={save.error} /> : null}
        </div>
      </SetupSection>

      {confirm === 'delete' && route && (
        <ConfirmDialog
          title={s.deleteConfirmTitle(routeName(route, lang))}
          body={s.deleteConfirmBody}
          confirmLabel={s.deleteRoute}
          danger
          busy={del.isPending}
          onCancel={() => setConfirm(null)}
          onConfirm={() =>
            del.mutate(undefined, {
              onSuccess: () => {
                setConfirm(null)
                onDeleted?.()
              },
              onError: () => setConfirm(null),
            })
          }
        />
      )}
      {confirm === 'deactivate' && route && (
        <ConfirmDialog
          title={s.deactivateConfirmTitle(routeName(route, lang))}
          body={s.deactivateConfirmBody}
          confirmLabel={s.deactivate}
          danger
          busy={activeMut.isPending}
          onCancel={() => setConfirm(null)}
          onConfirm={() => activeMut.mutate(false, { onSettled: () => setConfirm(null) })}
        />
      )}
    </div>
  )
}

function IconBtn({
  label,
  disabled,
  danger,
  onClick,
  children,
}: {
  label: string
  disabled?: boolean
  danger?: boolean
  onClick: () => void
  children: string
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`ml-1 inline-flex h-8 w-8 items-center justify-center rounded border border-slate-200 text-base disabled:opacity-30 ${
        danger ? 'text-red-700 hover:bg-red-50' : 'text-slate-700 hover:bg-slate-100'
      }`}
    >
      {children}
    </button>
  )
}
