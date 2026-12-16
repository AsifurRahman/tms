import { useState } from 'react'
import {
  createFarePeriod,
  deleteFarePeriod,
  setFarePeriodActive,
  updateFarePeriod,
  type FarePeriod,
} from '../../../api/fake/setup'
import { common } from '../../../i18n/common'
import { useI18n } from '../../../i18n/I18nProvider'
import { useStrings } from '../../../i18n/strings'
import { useFormat } from '../../../i18n/useFormat'
import {
  ActivePill,
  Button,
  ConfirmDialog,
  DataTable,
  Field,
  FormGrid,
  Modal,
  SetupErrorText,
  SetupSection,
  TextField,
  ToggleField,
  useCanEditSetup,
  useFieldError,
  useSetupMutation,
  type Column,
} from '../../setup-shared'
import { networkExtraStrings } from '../extraStrings'
import { overlappingPeriods } from '../util'

const dateInput =
  'mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 tabular-nums focus:border-emerald-600 focus:outline-none disabled:bg-slate-100'

/** Special fare periods (decision 5): list, add / edit, activate, delete; warns about overlapping active periods. */
export function FarePeriodsPanel({
  periods,
  selectedId,
  onOpenFares,
}: {
  periods: FarePeriod[]
  selectedId: string | null
  /** switch the matrix above to this period's fares */
  onOpenFares: (id: string) => void
}) {
  const x = useStrings(networkExtraStrings)
  const f = useFormat()
  const { lang } = useI18n()
  const canEdit = useCanEditSetup()
  const [editing, setEditing] = useState<FarePeriod | 'new' | null>(null)
  const [confirm, setConfirm] = useState<FarePeriod | null>(null)
  const toggle = useSetupMutation((v: { id: string; active: boolean }) => setFarePeriodActive(v.id, v.active))
  const del = useSetupMutation((id: string) => deleteFarePeriod(id))

  const columns: Column<FarePeriod>[] = [
    {
      key: 'name',
      header: x.colPeriod,
      render: (p) => (
        <span className={`font-medium ${p.id === selectedId ? 'text-emerald-800' : ''}`}>
          {lang === 'bn' ? p.nameBn : p.name}
          {overlappingPeriods(periods, p).length > 0 && (
            <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-normal text-amber-800">⚠ {x.overlapBadge}</span>
          )}
        </span>
      ),
    },
    { key: 'dates', header: x.colDates, className: 'tabular-nums', render: (p) => `${f.digits(p.from)} → ${f.digits(p.to)}` },
    { key: 'active', header: '', align: 'center', render: (p) => <ActivePill active={p.active} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (p) => (
        <span className="whitespace-nowrap">
          <Button variant="ghost" size="sm" onClick={() => onOpenFares(p.id)}>
            {x.editPeriodFares} →
          </Button>
          {canEdit && (
            <>
              <Button variant="ghost" size="sm" onClick={() => setEditing(p)}>
                {lang === 'bn' ? 'সম্পাদনা' : 'Edit'}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => toggle.mutate({ id: p.id, active: !p.active })}>
                {p.active ? x.deactivatePeriod : x.activatePeriod}
              </Button>
              <Button variant="ghost" size="sm" className="!text-red-700 hover:!bg-red-50" onClick={() => setConfirm(p)}>
                {x.deletePeriod}
              </Button>
            </>
          )}
        </span>
      ),
    },
  ]

  return (
    <SetupSection title={x.periodsTitle} actions={canEdit ? <Button onClick={() => setEditing('new')}>+ {x.newPeriod}</Button> : undefined}>
      <p className="mb-3 text-sm text-slate-600">{x.periodsDesc}</p>
      <DataTable rows={periods} columns={columns} rowKey={(p) => p.id} inactive={(p) => !p.active} empty={x.noPeriods} />
      <SetupErrorText error={toggle.error ?? del.error} className="mt-2" />

      {editing && <PeriodModal period={editing === 'new' ? undefined : editing} periods={periods} onClose={() => setEditing(null)} />}
      {confirm && (
        <ConfirmDialog
          title={x.deletePeriodTitle(lang === 'bn' ? confirm.nameBn : confirm.name)}
          body={x.deletePeriodBody}
          confirmLabel={x.deletePeriod}
          danger
          busy={del.isPending}
          onCancel={() => setConfirm(null)}
          onConfirm={() => del.mutate(confirm.id, { onSettled: () => setConfirm(null) })}
        />
      )}
    </SetupSection>
  )
}

function PeriodModal({ period, periods, onClose }: { period?: FarePeriod; periods: FarePeriod[]; onClose: () => void }) {
  const x = useStrings(networkExtraStrings)
  const c = useStrings(common)
  const f = useFormat()
  const { lang } = useI18n()
  const [name, setName] = useState(period?.name ?? '')
  const [nameBn, setNameBn] = useState(period?.nameBn ?? '')
  const [from, setFrom] = useState(period?.from ?? '')
  const [to, setTo] = useState(period?.to ?? '')
  const [active, setActive] = useState(period?.active ?? true)
  const [submitted, setSubmitted] = useState(false)
  const mut = useSetupMutation((input: Omit<FarePeriod, 'id'>) => (period ? updateFarePeriod(period.id, input) : createFarePeriod(input)))
  const fe = useFieldError(mut.error)

  const orderErr = from && to && to < from ? x.errPeriodOrder : null
  const overlaps = overlappingPeriods(periods, { id: period?.id, from, to, active })
  const submit = () => {
    setSubmitted(true)
    if (!name.trim() || !from || !to || orderErr) return
    mut.mutate({ name, nameBn, from, to, active }, { onSuccess: onClose })
  }

  return (
    <Modal
      title={period ? x.editPeriod : x.newPeriod}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {c.cancel}
          </Button>
          <Button disabled={mut.isPending} onClick={submit}>
            {x.savePeriod}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <FormGrid cols={2}>
          <TextField label={x.periodNameBn} value={nameBn} onChange={setNameBn} />
          <TextField label={x.periodNameEn} required value={name} error={submitted && !name.trim() ? x.errPeriodName : fe('name')} onChange={setName} />
          <Field label={x.periodFrom} required error={submitted && !from ? x.errPeriodFrom : fe('from')}>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={dateInput} />
          </Field>
          <Field label={x.periodTo} required error={submitted && !to ? x.errPeriodTo : (orderErr ?? fe('to'))}>
            <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={dateInput} />
          </Field>
        </FormGrid>
        <ToggleField label={x.periodActiveLabel} value={active} onChange={setActive} />
        {overlaps.length > 0 && (
          <p className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            ⚠ {x.overlapWarn(overlaps.map((o) => `${lang === 'bn' ? o.nameBn : o.name} (${f.digits(o.from)} → ${f.digits(o.to)})`).join(', '))}
          </p>
        )}
        <SetupErrorText error={mut.error && !fe('name') && !fe('from') && !fe('to') ? mut.error : null} />
      </div>
    </Modal>
  )
}
