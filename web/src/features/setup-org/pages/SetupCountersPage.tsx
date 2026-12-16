import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import {
  createCounter,
  listCounters,
  listStopNames,
  listUsers,
  setCounterActive,
  setupQk,
  updateCounter,
  type SetupCounter,
} from '../../../api/fake/setup'
import { useI18n } from '../../../i18n/I18nProvider'
import { useStrings } from '../../../i18n/strings'
import { useFormat } from '../../../i18n/useFormat'
import {
  ActivePill,
  Button,
  ConfirmDialog,
  DataTable,
  FormGrid,
  Modal,
  SelectField,
  SetupErrorText,
  SetupPage,
  SetupSection,
  TextField,
  ToggleField,
  setupSharedStrings,
  useCanEditSetup,
  useFieldError,
  useSetupErrorMessage,
  useSetupMutation,
  type Column,
} from '../../setup-shared'
import { common } from '../../../i18n/common'
import { setupOrgStrings } from '../strings'

type Draft = Omit<SetupCounter, 'id'>
const blank: Draft = { name: '', nameBn: '', stopName: '', phone: '', active: true }

/** /setup/counters: counters table with add/edit modal and deactivate. */
export function SetupCountersPage() {
  const s = useStrings(setupOrgStrings)
  const k = useStrings(setupSharedStrings)
  const f = useFormat()
  const { lang } = useI18n()
  const err = useSetupErrorMessage()
  const canEdit = useCanEditSetup()
  const counters = useQuery({ queryKey: setupQk.counters(), queryFn: listCounters })
  const users = useQuery({ queryKey: setupQk.users(), queryFn: listUsers })
  const [editing, setEditing] = useState<{ id: string | null; draft: Draft } | null>(null)
  const [toDeactivate, setToDeactivate] = useState<SetupCounter | null>(null)
  const toggle = useSetupMutation((v: { id: string; active: boolean }) => setCounterActive(v.id, v.active))

  const staffCount = (id: string, onlyActive = false) =>
    (users.data ?? []).filter((u) => u.counterId === id && (!onlyActive || u.active)).length
  const label = (x: SetupCounter) => (lang === 'bn' ? x.nameBn : x.name)

  const columns: Column<SetupCounter>[] = [
    { key: 'name', header: s.colName, render: (x) => (
      <div><div className="font-medium">{label(x)}</div><div className="text-xs text-slate-500">{lang === 'bn' ? x.name : x.nameBn}</div></div>
    ) },
    { key: 'stop', header: s.colStop, render: (x) => x.stopName },
    { key: 'phone', header: s.colPhone, render: (x) => (x.phone ? f.digits(x.phone) : '—') },
    { key: 'staff', header: s.colStaff, align: 'right', render: (x) => f.num(staffCount(x.id)) },
    { key: 'active', header: s.colStatus, render: (x) => <ActivePill active={x.active} /> },
    {
      key: 'actions',
      header: s.colActions,
      align: 'right',
      render: (x) => (
        <span className="inline-flex gap-1">
          <Button size="sm" variant="secondary" onClick={() => setEditing({ id: x.id, draft: { name: x.name, nameBn: x.nameBn, stopName: x.stopName, phone: x.phone, active: x.active } })}>
            {k.edit}
          </Button>
          {x.active ? (
            <Button size="sm" variant="ghost" onClick={() => setToDeactivate(x)}>{s.deactivate}</Button>
          ) : (
            <Button size="sm" variant="ghost" disabled={toggle.isPending} onClick={() => toggle.mutate({ id: x.id, active: true })}>{s.activate}</Button>
          )}
        </span>
      ),
    },
  ]

  const assignedMen = toDeactivate ? (users.data ?? []).filter((u) => u.counterId === toDeactivate.id && u.active && u.role === 'COUNTERMAN') : []

  return (
    <SetupPage
      title={s.countersTitle}
      description={s.countersDesc}
      actions={canEdit && <Button onClick={() => setEditing({ id: null, draft: blank })}>+ {s.addCounter}</Button>}
    >
      <SetupSection>
        {counters.isError && <p className="mb-2 text-red-700">{s.loadError}: {err(counters.error)}</p>}
        <DataTable
          rows={counters.data}
          loading={counters.isLoading}
          rowKey={(x) => x.id}
          columns={columns.filter((c) => canEdit || c.key !== 'actions')}
          inactive={(x) => !x.active}
          empty={s.countersEmpty}
        />
        <SetupErrorText error={toggle.error} className="mt-2" />
      </SetupSection>

      {editing && <CounterModal key={editing.id ?? 'new'} id={editing.id} initial={editing.draft} onClose={() => setEditing(null)} />}

      {toDeactivate && (
        <ConfirmDialog
          title={s.deactivateCounterTitle}
          danger
          confirmLabel={s.deactivate}
          busy={toggle.isPending}
          body={
            <div className="space-y-2">
              <p>{s.deactivateCounterBody(label(toDeactivate))}</p>
              <p className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-900">
                {assignedMen.length > 0 ? s.deactivateCounterMen(assignedMen.map((u) => u.name).join(', ')) : s.deactivateCounterNoMen}
              </p>
            </div>
          }
          onCancel={() => setToDeactivate(null)}
          onConfirm={() => toggle.mutate({ id: toDeactivate.id, active: false }, { onSuccess: () => setToDeactivate(null) })}
        />
      )}
    </SetupPage>
  )
}

function CounterModal({ id, initial, onClose }: { id: string | null; initial: Draft; onClose: () => void }) {
  const s = useStrings(setupOrgStrings)
  const k = useStrings(setupSharedStrings)
  const c = useStrings(common)
  const { lang } = useI18n()
  const [d, setD] = useState<Draft>(initial)
  const stops = useQuery({ queryKey: setupQk.stopNames(), queryFn: listStopNames })
  const save = useSetupMutation((v: Draft) => (id ? updateCounter(id, v) : createCounter(v)))
  const fe = useFieldError(save.error)
  const set = <K extends keyof Draft>(key: K, val: Draft[K]) => setD((p) => ({ ...p, [key]: val }))
  const options = (stops.data ?? []).map((x) => ({ value: x.name, label: lang === 'bn' ? `${x.nameBn} (${x.name})` : x.name }))
  // keep a stop that is no longer on any route selectable
  if (d.stopName && !options.some((o) => o.value === d.stopName)) options.push({ value: d.stopName, label: d.stopName })
  const known = ['name', 'stopName', 'phone']
  const field = (save.error as { field?: string } | null)?.field
  return (
    <Modal
      title={id ? s.editCounter : s.addCounter}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{c.cancel}</Button>
          <Button disabled={save.isPending} onClick={() => save.mutate(d, { onSuccess: onClose })}>{save.isPending ? k.saving : c.save}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <FormGrid cols={2}>
          <TextField label={s.counterNameBn} required value={d.nameBn} onChange={(x) => set('nameBn', x)} error={fe('name')} />
          <TextField label={s.counterNameEn} required value={d.name} onChange={(x) => set('name', x)} />
          <SelectField label={s.counterStop} required placeholder value={d.stopName} onChange={(x) => set('stopName', x)} options={options} hint={s.counterStopHint} error={fe('stopName')} />
          <TextField label={s.phone} type="tel" value={d.phone} maxLength={11} onChange={(x) => set('phone', x)} error={fe('phone')} />
        </FormGrid>
        <ToggleField label={k.active} value={d.active} onChange={(x) => set('active', x)} />
        <SetupErrorText error={field && known.includes(field) ? null : save.error} />
      </div>
    </Modal>
  )
}
