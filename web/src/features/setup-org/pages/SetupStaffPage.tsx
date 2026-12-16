import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import {
  createUser,
  listCounters,
  listUsers,
  resetUserPassword,
  setUserActive,
  setupQk,
  updateUser,
  type StaffUser,
  type UserWithPassword,
} from '../../../api/fake/setup'
import type { Role } from '../../../api/types'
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
import { setupOrgStrings } from '../strings'
import { CrewTab } from './CrewTab'

type Draft = Omit<StaffUser, 'id' | 'passwordResetAt'>
const blank: Draft = { name: '', phone: '', role: 'COUNTERMAN', counterId: null, active: true }
const ROLES: Role[] = ['OWNER', 'MANAGER', 'SUPERVISOR', 'COUNTERMAN']

/** /setup/staff: staff logins with role filter, add/edit, one-time temporary password, deactivate. */
export function SetupStaffPage() {
  const s = useStrings(setupOrgStrings)
  const k = useStrings(setupSharedStrings)
  const c = useStrings(common)
  const f = useFormat()
  const { lang } = useI18n()
  const err = useSetupErrorMessage()
  const canEdit = useCanEditSetup()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'crew' ? 'crew' : 'logins'
  const users = useQuery({ queryKey: setupQk.users(), queryFn: listUsers })
  const counters = useQuery({ queryKey: setupQk.counters(), queryFn: listCounters })
  const [filter, setFilter] = useState<Role | ''>('')
  const [editing, setEditing] = useState<{ id: string | null; draft: Draft } | null>(null)
  const [toDeactivate, setToDeactivate] = useState<StaffUser | null>(null)
  const [toReset, setToReset] = useState<StaffUser | null>(null)
  const [shown, setShown] = useState<UserWithPassword | null>(null)
  const toggle = useSetupMutation((v: { id: string; active: boolean }) => setUserActive(v.id, v.active))
  const reset = useSetupMutation((id: string) => resetUserPassword(id))

  const roleName = (r: Role) => c[`role_${r}` as keyof typeof c] as string
  const counterName = (id: string | null) => {
    const x = counters.data?.find((y) => y.id === id)
    return x ? (lang === 'bn' ? x.nameBn : x.name) : '—'
  }
  // owner decision 13: a counterman of a closed counter cannot log in until moved (FAKE: only shown here)
  const closed = (u: StaffUser) => u.role === 'COUNTERMAN' && u.active && counters.data?.find((x) => x.id === u.counterId)?.active === false
  const rows = users.data?.filter((u) => !filter || u.role === filter)

  const columns: Column<StaffUser>[] = [
    { key: 'name', header: s.staffName, render: (u) => <span className="font-medium">{u.name}</span> },
    { key: 'phone', header: s.phone, render: (u) => f.digits(u.phone) },
    { key: 'role', header: s.colRole, render: (u) => roleName(u.role) },
    {
      key: 'counter',
      header: s.colCounter,
      render: (u) => (
        <div>
          <div>{counterName(u.counterId)}</div>
          {closed(u) && <div className="mt-0.5 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-900" title={s.counterClosedHint}>{s.counterClosedMark}</div>}
        </div>
      ),
    },
    { key: 'active', header: s.colStatus, render: (u) => <ActivePill active={u.active} /> },
    {
      key: 'actions',
      header: s.colActions,
      align: 'right',
      render: (u) => !canEdit ? null : (
        <span className="inline-flex flex-wrap justify-end gap-1">
          <Button size="sm" variant="secondary" onClick={() => setEditing({ id: u.id, draft: { name: u.name, phone: u.phone, role: u.role, counterId: u.counterId, active: u.active } })}>
            {k.edit}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setToReset(u)}>{s.resetPassword}</Button>
          {u.active ? (
            <Button size="sm" variant="ghost" onClick={() => setToDeactivate(u)}>{s.deactivate}</Button>
          ) : (
            <Button size="sm" variant="ghost" disabled={toggle.isPending} onClick={() => toggle.mutate({ id: u.id, active: true })}>{s.activate}</Button>
          )}
        </span>
      ),
    },
  ]

  const roleDesc: Record<Role, string> = {
    OWNER: s.roleOwnerDesc,
    MANAGER: s.roleManagerDesc,
    SUPERVISOR: s.roleSupervisorDesc,
    COUNTERMAN: s.roleCountermanDesc,
    AGENT: '',
  }

  return (
    <SetupPage
      title={s.staffTitle}
      description={s.staffDesc}
      actions={canEdit && tab === 'logins' && <Button onClick={() => setEditing({ id: null, draft: blank })}>+ {s.addStaff}</Button>}
    >
      <div className="flex gap-1 border-b border-slate-200" role="tablist">
        {(['logins', 'crew'] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setParams(t === 'crew' ? { tab: 'crew' } : {}, { replace: true })}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === t ? 'border-emerald-600 text-emerald-800' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
          >
            {t === 'crew' ? s.tabCrew : s.tabLogins}
          </button>
        ))}
      </div>
      {tab === 'crew' ? <CrewTab /> : <>
      <SetupSection
        actions={
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value as Role | '')}
            className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm"
            aria-label={s.colRole}
          >
            <option value="">{s.allRoles}</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>{roleName(r)}</option>
            ))}
          </select>
        }
      >
        {users.isError && <p className="mb-2 text-red-700">{s.loadError}: {err(users.error)}</p>}
        <DataTable rows={rows} loading={users.isLoading} rowKey={(u) => u.id} columns={columns.filter((c) => canEdit || c.key !== 'actions')} inactive={(u) => !u.active} empty={s.staffEmpty} />
        <SetupErrorText error={toggle.error} className="mt-2" />
        <SetupErrorText error={reset.error} className="mt-2" />
      </SetupSection>

      <SetupSection title={s.rolesTitle}>
        <dl className="grid gap-3 sm:grid-cols-2">
          {ROLES.map((r) => (
            <div key={r} className="rounded border border-slate-200 p-3">
              <dt className="font-semibold">{roleName(r)}</dt>
              <dd className="mt-1 text-sm text-slate-600">{roleDesc[r]}</dd>
            </div>
          ))}
        </dl>
      </SetupSection>
      </>}

      {editing && (
        <StaffModal
          key={editing.id ?? 'new'}
          id={editing.id}
          initial={editing.draft}
          onClose={() => setEditing(null)}
          onCreated={setShown}
        />
      )}

      {toDeactivate && (
        <ConfirmDialog
          title={s.deactivateStaffTitle}
          body={s.deactivateStaffBody(toDeactivate.name)}
          danger
          confirmLabel={s.deactivate}
          busy={toggle.isPending}
          onCancel={() => setToDeactivate(null)}
          onConfirm={() => toggle.mutate({ id: toDeactivate.id, active: false }, { onSuccess: () => setToDeactivate(null), onError: () => setToDeactivate(null) })}
        />
      )}

      {toReset && (
        <ConfirmDialog
          title={s.resetTitle}
          body={s.resetBody(toReset.name)}
          busy={reset.isPending}
          confirmLabel={s.resetPassword}
          onCancel={() => setToReset(null)}
          onConfirm={() => reset.mutate(toReset.id, { onSuccess: (r) => { setToReset(null); setShown(r) }, onError: () => setToReset(null) })}
        />
      )}

      {shown && <TempPasswordDialog result={shown} onClose={() => setShown(null)} />}
    </SetupPage>
  )
}

function StaffModal({
  id,
  initial,
  onClose,
  onCreated,
}: {
  id: string | null
  initial: Draft
  onClose: () => void
  onCreated: (r: UserWithPassword) => void
}) {
  const s = useStrings(setupOrgStrings)
  const k = useStrings(setupSharedStrings)
  const c = useStrings(common)
  const { lang } = useI18n()
  const [d, setD] = useState<Draft>(initial)
  const counters = useQuery({ queryKey: setupQk.counters(), queryFn: listCounters })
  const save = useSetupMutation(async (v: Draft) => (id ? { user: await updateUser(id, v), tempPassword: null } : { ...(await createUser(v)) }))
  const fe = useFieldError(save.error)
  const set = <K extends keyof Draft>(key: K, val: Draft[K]) => setD((p) => ({ ...p, [key]: val }))
  const needsCounter = d.role === 'COUNTERMAN'
  const roleName = (r: Role) => c[`role_${r}` as keyof typeof c] as string
  const options = (counters.data ?? [])
    .filter((x) => x.active || x.id === d.counterId)
    .map((x) => ({ value: x.id, label: lang === 'bn' ? x.nameBn : x.name }))
  const field = (save.error as { field?: string } | null)?.field
  const known = ['name', 'phone', 'counterId', 'role']
  return (
    <Modal
      title={id ? s.editStaff : s.addStaff}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{c.cancel}</Button>
          <Button
            disabled={save.isPending}
            onClick={() =>
              save.mutate(d, {
                onSuccess: (r) => {
                  onClose()
                  if (!id && r.tempPassword) onCreated({ user: r.user, tempPassword: r.tempPassword })
                },
              })
            }
          >
            {save.isPending ? k.saving : c.save}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <FormGrid cols={2}>
          <TextField label={s.staffName} required value={d.name} onChange={(x) => set('name', x)} error={fe('name')} />
          <TextField label={s.staffPhone} required type="tel" value={d.phone} maxLength={11} onChange={(x) => set('phone', x)} hint={s.staffPhoneHint} error={fe('phone')} />
          <SelectField
            label={s.staffRole}
            required
            value={d.role}
            onChange={(r) => setD((p) => ({ ...p, role: r, counterId: r === 'COUNTERMAN' ? p.counterId : null }))}
            options={ROLES.map((r) => ({ value: r, label: roleName(r) }))}
            error={fe('role')}
          />
          {needsCounter && (
            <SelectField
              label={s.staffCounter}
              required
              placeholder
              value={d.counterId ?? ''}
              onChange={(x) => set('counterId', x || null)}
              options={options}
              hint={s.staffCounterHint}
              error={fe('counterId')}
            />
          )}
        </FormGrid>
        {id && <ToggleField label={s.staffActive} value={d.active} onChange={(x) => set('active', x)} />}
        <SetupErrorText error={field && known.includes(field) ? null : save.error} />
      </div>
    </Modal>
  )
}

function TempPasswordDialog({ result, onClose }: { result: UserWithPassword; onClose: () => void }) {
  const s = useStrings(setupOrgStrings)
  const c = useStrings(common)
  const [copied, setCopied] = useState(false)
  const copy = () => {
    void navigator.clipboard?.writeText(result.tempPassword).then(() => setCopied(true))
  }
  return (
    <Modal title={s.tempPasswordTitle} onClose={onClose} footer={<Button onClick={onClose}>{c.close}</Button>}>
      <p className="text-slate-700">{s.tempPasswordBody(result.user.name, result.user.phone)}</p>
      <div className="mt-4 flex items-center gap-3">
        <code className="rounded bg-slate-100 px-4 py-2 text-2xl font-bold tracking-widest">{result.tempPassword}</code>
        <Button variant="secondary" onClick={copy}>{copied ? s.copied : s.copy}</Button>
      </div>
    </Modal>
  )
}
