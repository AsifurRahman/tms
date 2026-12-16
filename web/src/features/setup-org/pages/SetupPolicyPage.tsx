import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { getPolicy, setupQk, updatePolicy, type RefundBand, type SetupPolicy } from '../../../api/fake/setup'
import { common } from '../../../i18n/common'
import { useStrings } from '../../../i18n/strings'
import { useFormat } from '../../../i18n/useFormat'
import {
  Button,
  FormGrid,
  NumberField,
  SetupErrorText,
  SetupPage,
  SetupSection,
  setupSharedStrings,
  useCanEditSetup,
  useFieldError,
  useSetupErrorMessage,
  useSetupMutation,
} from '../../setup-shared'
import { setupOrgStrings } from '../strings'

/** /setup/policy: refund bands, seat hold, sales close, cash shortfall tolerance. */
export function SetupPolicyPage() {
  const s = useStrings(setupOrgStrings)
  const c = useStrings(common)
  const err = useSetupErrorMessage()
  const q = useQuery({ queryKey: setupQk.policy(), queryFn: getPolicy })
  return (
    <SetupPage title={s.policyTitle} description={s.policyDesc}>
      {q.isError && <p className="text-red-700">{s.loadError}: {err(q.error)}</p>}
      {q.isLoading && <p className="text-slate-500">{c.loading}</p>}
      {q.data && <PolicyForm initial={q.data} />}
    </SetupPage>
  )
}

interface Row {
  hours: number | null
  percent: number | null
}

const toRows = (bands: RefundBand[]): Row[] => bands.map((b) => ({ hours: b.minMinutesBefore / 60, percent: b.refundPercent }))

/** Sorted bands (largest hours first) with derived upper bounds; null when a row is incomplete. */
function toBands(rows: Row[]): RefundBand[] | null {
  if (rows.some((r) => r.hours === null || r.percent === null)) return null
  const sorted = [...rows].sort((a, b) => (b.hours as number) - (a.hours as number))
  return sorted.map((r, i) => ({
    minMinutesBefore: Math.round((r.hours as number) * 60),
    maxMinutesBefore: i === 0 ? null : Math.round((sorted[i - 1].hours as number) * 60),
    refundPercent: r.percent as number,
  }))
}

function PolicyForm({ initial }: { initial: SetupPolicy }) {
  const s = useStrings(setupOrgStrings)
  const k = useStrings(setupSharedStrings)
  const f = useFormat()
  const [rows, setRows] = useState<Row[]>(toRows(initial.refundBands))
  const [hold, setHold] = useState<number | null>(initial.holdMinutes)
  const [close, setClose] = useState<number | null>(initial.salesCloseMinutesBefore)
  const [tol, setTol] = useState<number | null>(initial.cashShortfallTolerancePoisha / 100)
  const [quota, setQuota] = useState<number | null>(initial.quotaCutoffMinutes)
  const [limit, setLimit] = useState<number | null>(initial.refundApprovalLimitPoisha / 100)
  const [exFare, setExFare] = useState<number | null>(600)
  const [exHours, setExHours] = useState<number | null>(5)
  const canEdit = useCanEditSetup()
  const [savedAt, setSavedAt] = useState(false)
  const save = useSetupMutation((p: SetupPolicy) => updatePolicy(p))
  const fe = useFieldError(save.error)
  const dirty = () => setSavedAt(false)

  // per-row problems shown inline (the store re-validates on save)
  const rowError = (i: number): string | null => {
    const r = rows[i]
    if (r.hours === null || r.hours < 0) return s.bandInvalidHours
    if (!Number.isInteger(r.hours)) return s.bandWholeHours
    if (r.percent === null || r.percent < 0 || r.percent > 100) return s.bandInvalidPercent
    if (rows.some((o, j) => j !== i && o.hours === r.hours)) return s.bandDuplicate
    const higher = rows.filter((o) => o.hours !== null && o.hours > (r.hours as number))
    if (higher.some((o) => o.percent !== null && (o.percent as number) < (r.percent as number))) return s.bandRising
    return null
  }
  const rowsOk = rows.length > 0 && rows.every((_, i) => rowError(i) === null) && rows.some((r) => r.hours === 0)
  const bands = toBands(rows)
  const needZero = rows.length > 0 && !rows.some((r) => r.hours === 0)

  const rangeText = (b: RefundBand) => {
    const lo = f.digits(String(b.minMinutesBefore / 60))
    const hi = b.maxMinutesBefore === null ? null : f.digits(String(b.maxMinutesBefore / 60))
    if (hi === null && b.minMinutesBefore === 0) return s.bandAlways
    if (hi === null) return s.bandFrom(lo)
    if (b.minMinutesBefore === 0) return s.bandBelow(hi)
    return s.bandBetween(lo, hi)
  }

  // worked example, whole taka, floored
  const exBand =
    rowsOk && bands && exHours !== null
      ? bands.find((b) => exHours * 60 >= b.minMinutesBefore)
      : undefined
  const exRefundTk = exBand && exFare !== null ? Math.floor((exFare * exBand.refundPercent) / 100) : null

  const submit = () => {
    const b = toBands(rows)
    if (!b || hold === null || close === null || tol === null || quota === null || limit === null) return
    setRows(toRows(b))
    save.mutate(
      {
        refundBands: b,
        holdMinutes: hold,
        salesCloseMinutesBefore: close,
        cashShortfallTolerancePoisha: Math.round(tol * 100),
        quotaCutoffMinutes: quota,
        refundApprovalLimitPoisha: Math.round(limit * 100),
      },
      { onSuccess: () => setSavedAt(true) },
    )
  }
  const canSave = rowsOk && [hold, close, tol, quota, limit].every((x) => x !== null)

  return (
    <fieldset disabled={!canEdit} className="min-w-0 space-y-4 border-0 p-0">
      <SetupSection title={s.secRefund}>
        <p className="mb-3 text-sm text-slate-600">{s.refundHint}</p>
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-2 text-left font-medium">{s.bandHours}</th>
                <th className="px-3 py-2 text-left font-medium">{s.bandPercent}</th>
                <th className="px-3 py-2 text-left font-medium">{s.bandRange}</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r, i) => {
                const e = rowError(i)
                const sortedIdx = bands ? [...rows].sort((a, b) => (b.hours as number) - (a.hours as number)).indexOf(r) : -1
                return (
                  <tr key={i} className="align-top">
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        min={0}
                        step={1}
                        value={r.hours ?? ''}
                        onChange={(ev) => {
                          dirty()
                          setRows((p) => p.map((x, j) => (j === i ? { ...x, hours: ev.target.value === '' ? null : Number(ev.target.value) } : x)))
                        }}
                        className="w-28 rounded border border-slate-300 px-2 py-1 tabular-nums"
                      />
                      {e && <p className="mt-1 text-xs text-red-700">{e}</p>}
                      {!e && fe(`refundBands.${sortedIdx}`) && <p className="mt-1 text-xs text-red-700">{fe(`refundBands.${sortedIdx}`)}</p>}
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={r.percent ?? ''}
                        onChange={(ev) => {
                          dirty()
                          setRows((p) => p.map((x, j) => (j === i ? { ...x, percent: ev.target.value === '' ? null : Number(ev.target.value) } : x)))
                        }}
                        className="w-24 rounded border border-slate-300 px-2 py-1 tabular-nums"
                      />
                    </td>
                    <td className="px-3 py-2 text-slate-600">
                      {bands && rowsOk ? rangeText(bands[[...rows].sort((a, b) => (b.hours as number) - (a.hours as number)).indexOf(r)]) : '—'}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Button size="sm" variant="ghost" disabled={rows.length <= 1} onClick={() => { dirty(); setRows((p) => p.filter((_, j) => j !== i)) }}>
                        {s.removeBand}
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button variant="secondary" onClick={() => { dirty(); setRows((p) => [...p, { hours: null, percent: null }]) }}>+ {s.addBand}</Button>
          <span className="text-xs text-slate-500">{s.bandUnsorted}</span>
        </div>
        {needZero && <p className="mt-2 text-xs text-red-700">{s.bandNeedZero}</p>}
        {fe('refundBands') && <p className="mt-2 text-xs text-red-700">{fe('refundBands')}</p>}

        <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
          <div className="mb-2 text-sm font-semibold text-emerald-900">{s.example}</div>
          <div className="flex flex-wrap gap-4">
            <NumberField label={s.exampleFare} className="w-40" min={0} value={exFare} onChange={setExFare} />
            <NumberField label={s.exampleHours} className="w-52" min={0} step={0.5} value={exHours} onChange={setExHours} />
          </div>
          {exBand && exRefundTk !== null && exFare !== null && exHours !== null && (
            <p className="mt-2 text-emerald-900">
              {s.exampleResult(f.taka(exFare * 100), f.digits(String(exHours)), f.percent(exBand.refundPercent), f.taka(exRefundTk * 100))}
            </p>
          )}
        </div>
      </SetupSection>

      <SetupSection title={s.secRules}>
        <FormGrid cols={2}>
          <NumberField label={s.holdMinutes} min={1} max={60} value={hold} onChange={(x) => { dirty(); setHold(x) }} suffix={s.minutes} hint={s.holdHint} error={fe('holdMinutes')} />
          <NumberField label={s.salesClose} min={0} max={240} value={close} onChange={(x) => { dirty(); setClose(x) }} suffix={s.minutes} hint={s.salesCloseHint} error={fe('salesCloseMinutesBefore')} />
          <NumberField label={s.shortfall} min={0} value={tol} onChange={(x) => { dirty(); setTol(x) }} suffix="৳" hint={tol === 0 ? s.shortfallHintZero : s.shortfallHint(f.taka((tol ?? 0) * 100))} error={fe('cashShortfallTolerancePoisha')} />
          <NumberField label={s.quotaCutoff} min={0} value={quota} onChange={(x) => { dirty(); setQuota(x) }} suffix={s.minutes} hint={s.quotaCutoffHint} error={fe('quotaCutoffMinutes')} />
          <NumberField label={s.refundLimit} min={0} value={limit} onChange={(x) => { dirty(); setLimit(x) }} suffix="৳" hint={s.refundLimitHint} error={fe('refundApprovalLimitPoisha')} />
        </FormGrid>
      </SetupSection>

      <SetupErrorText error={save.error && (save.error as { field?: string }).field ? null : save.error} />
      {canEdit && (
        <div className="flex items-center gap-3">
          <Button disabled={save.isPending || !canSave} onClick={submit}>
            {save.isPending ? k.saving : s.savePolicy}
          </Button>
          {savedAt && <span className="text-sm text-emerald-700">{k.saved}</span>}
        </div>
      )}
    </fieldset>
  )
}
