import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import {
  createStop,
  deleteStop,
  getStopUsage,
  listStops,
  setStopActive,
  setupQk,
  updateStop,
  type SetupStop,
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

/** The one shared stop list (decision 8): add, rename, deactivate; delete only when no route or counter uses it. */
export function StopsPanel() {
  const x = useStrings(networkExtraStrings)
  const c = useStrings(common)
  const f = useFormat()
  const { lang } = useI18n()
  const canEdit = useCanEditSetup()
  const stops = useQuery({ queryKey: setupQk.stops(), queryFn: listStops })
  const usage = useQuery({ queryKey: [...setupQk.stops(), 'usage'], queryFn: getStopUsage })
  const [editing, setEditing] = useState<SetupStop | 'new' | null>(null)
  const [confirm, setConfirm] = useState<{ kind: 'delete' | 'deactivate'; stop: SetupStop } | null>(null)

  const toggle = useSetupMutation((v: { id: string; active: boolean }) => setStopActive(v.id, v.active))
  const del = useSetupMutation((id: string) => deleteStop(id))

  const columns: Column<SetupStop>[] = [
    { key: 'bn', header: x.stopNameBn, render: (st) => <span className="font-medium">{st.nameBn}</span> },
    { key: 'en', header: x.stopNameEn, render: (st) => st.name },
    {
      key: 'use',
      header: x.colUsedBy,
      render: (st) => {
        const u = usage.data?.[st.id]
        if (!u) return '…'
        return u.routes + u.counters === 0 ? <span className="text-slate-400">{x.notUsed}</span> : x.usedBy(f.num(u.routes), f.num(u.counters))
      },
    },
    { key: 'active', header: '', align: 'center', render: (st) => <ActivePill active={st.active} /> },
  ]
  if (canEdit)
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      render: (st) => {
        const u = usage.data?.[st.id]
        const used = !u || u.routes + u.counters > 0
        return (
          <span className="whitespace-nowrap">
            <Button variant="ghost" size="sm" onClick={() => setEditing(st)}>
              {lang === 'bn' ? 'সম্পাদনা' : 'Edit'}
            </Button>
            {st.active ? (
              <Button variant="ghost" size="sm" onClick={() => setConfirm({ kind: 'deactivate', stop: st })}>
                {lang === 'bn' ? 'বন্ধ করুন' : 'Deactivate'}
              </Button>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => toggle.mutate({ id: st.id, active: true })}>
                {lang === 'bn' ? 'চালু করুন' : 'Activate'}
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="!text-red-700 hover:!bg-red-50"
              disabled={used}
              title={used ? x.inUseCannotDelete : undefined}
              onClick={() => setConfirm({ kind: 'delete', stop: st })}
            >
              {x.deleteStop}
            </Button>
          </span>
        )
      },
    })

  return (
    <SetupSection
      title={x.stopsTitle2}
      actions={canEdit ? <Button onClick={() => setEditing('new')}>+ {x.newStop}</Button> : undefined}
    >
      <p className="mb-3 text-sm text-slate-600">{x.stopsDesc2}</p>
      {stops.isError ? (
        <div className="flex items-center gap-3">
          <SetupErrorText error={stops.error} className="flex-1" />
          <Button variant="secondary" onClick={() => stops.refetch()}>
            {c.retry}
          </Button>
        </div>
      ) : (
        <DataTable rows={stops.data} loading={stops.isLoading} columns={columns} rowKey={(st) => st.id} inactive={(st) => !st.active} empty={x.noStops} />
      )}
      <SetupErrorText error={toggle.error ?? del.error} className="mt-2" />

      {editing && <StopModal stop={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {confirm && (
        <ConfirmDialog
          title={confirm.kind === 'delete' ? x.deleteStopTitle(lang === 'bn' ? confirm.stop.nameBn : confirm.stop.name) : x.deactivateStopTitle(lang === 'bn' ? confirm.stop.nameBn : confirm.stop.name)}
          body={confirm.kind === 'delete' ? x.deleteStopBody : x.deactivateStopBody}
          confirmLabel={confirm.kind === 'delete' ? x.deleteStop : lang === 'bn' ? 'বন্ধ করুন' : 'Deactivate'}
          danger
          busy={toggle.isPending || del.isPending}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            const { kind, stop } = confirm
            if (kind === 'delete') del.mutate(stop.id, { onSettled: () => setConfirm(null) })
            else toggle.mutate({ id: stop.id, active: false }, { onSettled: () => setConfirm(null) })
          }}
        />
      )}
    </SetupSection>
  )
}

function StopModal({ stop, onClose }: { stop?: SetupStop; onClose: () => void }) {
  const x = useStrings(networkExtraStrings)
  const c = useStrings(common)
  const [name, setName] = useState(stop?.name ?? '')
  const [nameBn, setNameBn] = useState(stop?.nameBn ?? '')
  const [active, setActive] = useState(stop?.active ?? true)
  const [submitted, setSubmitted] = useState(false)
  const mut = useSetupMutation((input: { name: string; nameBn: string; active: boolean }) =>
    stop ? updateStop(stop.id, input) : createStop(input),
  )
  const fe = useFieldError(mut.error)
  const submit = () => {
    setSubmitted(true)
    if (!name.trim() || !nameBn.trim()) return
    mut.mutate({ name, nameBn, active }, { onSuccess: onClose })
  }
  return (
    <Modal
      title={stop ? x.editStop : x.newStop}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {c.cancel}
          </Button>
          <Button disabled={mut.isPending} onClick={submit}>
            {x.saveStop}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <TextField label={x.stopNameBn} required value={nameBn} error={submitted && !nameBn.trim() ? x.errStopNames : fe('nameBn')} onChange={setNameBn} />
        <TextField label={x.stopNameEn} required value={name} error={submitted && !name.trim() ? x.errStopNames : fe('name')} onChange={setName} />
        <ToggleField label={x.stopActiveLabel} value={active} onChange={setActive} />
        <SetupErrorText error={mut.error && !fe('name') && !fe('nameBn') ? mut.error : null} />
      </div>
    </Modal>
  )
}
