import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { createCrew, listCrew, setCrewActive, setupQk, updateCrew, type CrewInput, type CrewMember } from '../../../api/fake/setup'
import { common } from '../../../i18n/common'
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
import { setupOrgStrings } from '../strings'

const blank: CrewInput = { name: '', nameBn: '', role: 'DRIVER', phone: '', licenseNo: '', active: true }

/** Staff page tab "Drivers and supervisors" (owner decision 6): crew shown in schedules and on the departure sheet. */
export function CrewTab() {
  const s = useStrings(setupOrgStrings)
  const k = useStrings(setupSharedStrings)
  const f = useFormat()
  const { lang } = useI18n()
  const err = useSetupErrorMessage()
  const canEdit = useCanEditSetup()
  const crew = useQuery({ queryKey: setupQk.crew(), queryFn: listCrew })
  const [filter, setFilter] = useState<'' | 'DRIVER' | 'SUPERVISOR'>('')
  const [editing, setEditing] = useState<{ id: string | null; draft: CrewInput } | null>(null)
  const [toDeactivate, setToDeactivate] = useState<CrewMember | null>(null)
  const toggle = useSetupMutation((v: { id: string; active: boolean }) => setCrewActive(v.id, v.active))
  const rows = crew.data?.filter((m) => !filter || m.role === filter)
  const roleName = (r: CrewMember['role']) => (r === 'DRIVER' ? s.crewRoleDRIVER : s.crewRoleSUPERVISOR)

  const columns: Column<CrewMember>[] = [
    {
      key: 'name',
      header: s.staffName,
      render: (m) => (
        <div>
          <div className="font-medium">{lang === 'bn' ? m.nameBn : m.name}</div>
          <div className="text-xs text-slate-500">{lang === 'bn' ? m.name : m.nameBn}</div>
        </div>
      ),
    },
    { key: 'role', header: s.crewRole, render: (m) => roleName(m.role) },
    { key: 'phone', header: s.phone, render: (m) => f.digits(m.phone) },
    { key: 'lic', header: s.crewLicense, render: (m) => m.licenseNo || '—' },
    { key: 'active', header: s.colStatus, render: (m) => <ActivePill active={m.active} /> },
    ...(canEdit
      ? [
          {
            key: 'actions',
            header: s.colActions,
            align: 'right' as const,
            render: (m: CrewMember) => (
              <span className="inline-flex gap-1">
                <Button size="sm" variant="secondary" onClick={() => setEditing({ id: m.id, draft: { name: m.name, nameBn: m.nameBn, role: m.role, phone: m.phone, licenseNo: m.licenseNo ?? '', active: m.active } })}>
                  {k.edit}
                </Button>
                {m.active ? (
                  <Button size="sm" variant="ghost" onClick={() => setToDeactivate(m)}>{s.deactivate}</Button>
                ) : (
                  <Button size="sm" variant="ghost" disabled={toggle.isPending} onClick={() => toggle.mutate({ id: m.id, active: true })}>{s.activate}</Button>
                )}
              </span>
            ),
          },
        ]
      : []),
  ]

  return (
    <>
      <SetupSection
        actions={
          <>
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value as '' | 'DRIVER' | 'SUPERVISOR')}
              className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm"
              aria-label={s.crewRole}
            >
              <option value="">{s.allCrew}</option>
              <option value="DRIVER">{s.crewRoleDRIVER}</option>
              <option value="SUPERVISOR">{s.crewRoleSUPERVISOR}</option>
            </select>
            {canEdit && <Button onClick={() => setEditing({ id: null, draft: blank })}>+ {s.addCrew}</Button>}
          </>
        }
      >
        <p className="mb-3 text-sm text-slate-600">{s.crewDesc}</p>
        {crew.isError && <p className="mb-2 text-red-700">{s.loadError}: {err(crew.error)}</p>}
        <DataTable rows={rows} loading={crew.isLoading} rowKey={(m) => m.id} columns={columns} inactive={(m) => !m.active} empty={s.crewEmpty} />
        <SetupErrorText error={toggle.error} className="mt-2" />
      </SetupSection>

      {editing && <CrewModal key={editing.id ?? 'new'} id={editing.id} initial={editing.draft} onClose={() => setEditing(null)} />}

      {toDeactivate && (
        <ConfirmDialog
          title={s.deactivateCrewTitle}
          body={s.deactivateCrewBody(lang === 'bn' ? toDeactivate.nameBn : toDeactivate.name)}
          danger
          confirmLabel={s.deactivate}
          busy={toggle.isPending}
          onCancel={() => setToDeactivate(null)}
          onConfirm={() => toggle.mutate({ id: toDeactivate.id, active: false }, { onSuccess: () => setToDeactivate(null), onError: () => setToDeactivate(null) })}
        />
      )}
    </>
  )
}

function CrewModal({ id, initial, onClose }: { id: string | null; initial: CrewInput; onClose: () => void }) {
  const s = useStrings(setupOrgStrings)
  const k = useStrings(setupSharedStrings)
  const c = useStrings(common)
  const [d, setD] = useState<CrewInput>(initial)
  const save = useSetupMutation((v: CrewInput) => (id ? updateCrew(id, v) : createCrew(v)))
  const fe = useFieldError(save.error)
  const set = <K extends keyof CrewInput>(key: K, val: CrewInput[K]) => setD((p) => ({ ...p, [key]: val }))
  const field = (save.error as { field?: string } | null)?.field
  const known = ['name', 'role', 'phone', 'licenseNo']
  return (
    <Modal
      title={id ? s.editCrew : s.addCrew}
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
          <TextField label={s.crewNameBn} required value={d.nameBn} onChange={(x) => set('nameBn', x)} error={fe('name')} />
          <TextField label={s.crewName} required value={d.name} onChange={(x) => set('name', x)} />
          <SelectField
            label={s.crewRole}
            required
            value={d.role}
            onChange={(r) => setD((p) => ({ ...p, role: r as CrewInput['role'], licenseNo: r === 'DRIVER' ? p.licenseNo ?? '' : null }))}
            options={[{ value: 'DRIVER', label: s.crewRoleDRIVER }, { value: 'SUPERVISOR', label: s.crewRoleSUPERVISOR }]}
            error={fe('role')}
          />
          <TextField label={s.crewPhone} required type="tel" value={d.phone} maxLength={11} onChange={(x) => set('phone', x)} hint={s.staffPhoneHint} error={fe('phone')} />
          {d.role === 'DRIVER' && (
            <TextField label={s.crewLicense} required value={d.licenseNo ?? ''} onChange={(x) => set('licenseNo', x)} hint={s.crewLicenseHint} error={fe('licenseNo')} />
          )}
        </FormGrid>
        {id && <ToggleField label={s.staffActive} value={d.active} onChange={(x) => set('active', x)} />}
        <SetupErrorText error={field && known.includes(field) ? null : save.error} />
      </div>
    </Modal>
  )
}
