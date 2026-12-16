import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import {
  COACH_TYPES,
  createBus,
  listBuses,
  listLayouts,
  listSchedules,
  setBusActive,
  setupQk,
  updateBus,
  type BusInput,
  type CoachType,
  type SetupBus,
} from '../../../api/fake/setup'
import { common } from '../../../i18n/common'
import { useStrings } from '../../../i18n/strings'
import { useFormat } from '../../../i18n/useFormat'
import { to } from '../../../routes'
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
  useSetupMutation,
  type Column,
} from '../../setup-shared'
import { setupFleetStrings } from '../strings'

const COACH_BADGE: Record<CoachType, string> = {
  NON_AC: 'bg-orange-100 text-orange-800',
  AC: 'bg-sky-100 text-sky-800',
  BUSINESS: 'bg-violet-100 text-violet-800',
  SLEEPER: 'bg-indigo-100 text-indigo-800',
  DOUBLE_DECK_SLEEPER: 'bg-fuchsia-100 text-fuchsia-800',
}

type BusForm = { name: string; registrationNo: string; busType: CoachType | ''; layoutId: string; active: boolean }

/** /setup/buses: buses (registration, coach type, seat layout), add/edit in a modal, deactivate with confirm. */
export function SetupBusesPage() {
  const s = useStrings(setupFleetStrings)
  const k = useStrings(setupSharedStrings)
  const f = useFormat()
  const canEdit = useCanEditSetup()
  const buses = useQuery({ queryKey: setupQk.buses(), queryFn: listBuses })
  const layouts = useQuery({ queryKey: setupQk.layouts(), queryFn: listLayouts })
  const schedules = useQuery({ queryKey: setupQk.schedules(), queryFn: listSchedules })
  const [editing, setEditing] = useState<SetupBus | 'new' | null>(null)
  const [toDeactivate, setToDeactivate] = useState<SetupBus | null>(null)
  const toggle = useSetupMutation(({ id, active }: { id: string; active: boolean }) => setBusActive(id, active))

  const layoutById = new Map((layouts.data ?? []).map((l) => [l.id, l]))
  const activeSchedules = (busId: string) => (schedules.data ?? []).filter((x) => x.busId === busId && x.active).length
  const allSchedules = (busId: string) => (schedules.data ?? []).filter((x) => x.busId === busId).length

  const columns: Column<SetupBus>[] = [
    { key: 'name', header: s.colBusName, render: (b) => <span className="font-medium text-slate-900">{b.name}</span> },
    { key: 'reg', header: s.colReg, render: (b) => <span className="font-mono text-[13px]">{b.registrationNo}</span> },
    {
      key: 'type',
      header: s.colCoachType,
      render: (b) => (
        <span
          className={`inline-block rounded px-2 py-0.5 text-xs font-semibold ${COACH_BADGE[b.busType] ?? 'bg-slate-100 text-slate-700'}`}
        >
          {k[`busType_${b.busType}`]}
        </span>
      ),
    },
    {
      key: 'layout',
      header: s.colLayout,
      render: (b) => {
        const l = layoutById.get(b.layoutId)
        if (!l) return <span className="text-slate-400">—</span>
        return (
          <span onClick={(e) => e.stopPropagation()}>
            <Link to={to.setupLayouts(l.id)} className="text-emerald-700 hover:underline">
              {l.name}
            </Link>
            <span className="ml-2 text-xs text-slate-500">{s.seatsN(f.num(l.seats.length))}</span>
          </span>
        )
      },
    },
    {
      key: 'schedules',
      header: s.colSchedules,
      render: (b) => {
        const n = allSchedules(b.id)
        return n ? (
          <span onClick={(e) => e.stopPropagation()}>
            <Link to={to.setupSchedule()} className="text-emerald-700 hover:underline">
              {s.schedulesN(f.num(n))}
            </Link>
          </span>
        ) : (
          <span className="text-slate-400">{s.noSchedules}</span>
        )
      },
    },
    { key: 'active', header: s.colStatus, render: (b) => <ActivePill active={b.active} /> },
    ...(!canEdit
      ? []
      : [
    {
      key: 'actions',
      header: k.actions,
      align: 'right',
      render: (b) => (
        <span className="inline-flex gap-1" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="ghost" onClick={() => setEditing(b)}>
            {k.edit}
          </Button>
          {b.active ? (
            <Button size="sm" variant="ghost" className="text-red-700 hover:bg-red-50" onClick={() => setToDeactivate(b)}>
              {s.deactivate}
            </Button>
          ) : (
            <Button size="sm" variant="ghost" disabled={toggle.isPending} onClick={() => toggle.mutate({ id: b.id, active: true })}>
              {s.activate}
            </Button>
          )}
        </span>
      ),
    },
      ] as Column<SetupBus>[]),
  ]

  const total = buses.data?.length ?? 0
  const activeN = buses.data?.filter((b) => b.active).length ?? 0

  return (
    <SetupPage title={s.busesTitle} description={s.busesDesc} actions={canEdit ? <Button onClick={() => setEditing('new')}>+ {s.addBus}</Button> : undefined}>
      <SetupSection>
        {buses.data && <p className="mb-3 text-sm text-slate-600">{s.busesCount(f.num(total), f.num(activeN))}</p>}
        {buses.error ? <SetupErrorText error={buses.error} className="mb-3" /> : null}
        <SetupErrorText error={toggle.error} className="mb-3" />
        <DataTable
          rows={buses.data}
          loading={buses.isLoading}
          columns={columns}
          rowKey={(b) => b.id}
          empty={s.busesEmpty}
          inactive={(b) => !b.active}
          onRowClick={canEdit ? (b) => setEditing(b) : undefined}
        />
      </SetupSection>

      {canEdit && editing && <BusModal bus={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}

      {toDeactivate && (
        <ConfirmDialog
          title={s.deactivateBusTitle(toDeactivate.name)}
          danger
          busy={toggle.isPending}
          confirmLabel={s.deactivate}
          body={
            <div className="space-y-2">
              <p>{s.deactivateBusBody}</p>
              {activeSchedules(toDeactivate.id) > 0 && (
                <p className="rounded bg-amber-50 px-3 py-2 text-amber-900">{s.deactivateBusSchedules(f.num(activeSchedules(toDeactivate.id)))}</p>
              )}
            </div>
          }
          onCancel={() => setToDeactivate(null)}
          onConfirm={() => toggle.mutate({ id: toDeactivate.id, active: false }, { onSuccess: () => setToDeactivate(null) })}
        />
      )}
    </SetupPage>
  )
}

function BusModal({ bus, onClose }: { bus: SetupBus | null; onClose: () => void }) {
  const s = useStrings(setupFleetStrings)
  const k = useStrings(setupSharedStrings)
  const c = useStrings(common)
  const f = useFormat()
  const layouts = useQuery({ queryKey: setupQk.layouts(), queryFn: listLayouts })
  const [form, setForm] = useState<BusForm>(
    bus
      ? { name: bus.name, registrationNo: bus.registrationNo, busType: bus.busType, layoutId: bus.layoutId, active: bus.active }
      : { name: '', registrationNo: '', busType: '', layoutId: '', active: true },
  )
  const save = useSetupMutation((input: BusInput) => (bus ? updateBus(bus.id, input) : createBus(input)))
  const fe = useFieldError(save.error)
  const set = <K extends keyof BusForm>(key: K, v: BusForm[K]) => setForm((x) => ({ ...x, [key]: v }))

  const submit = () =>
    save.mutate(
      // no name typed: staff see the registration number instead
      { ...form, name: form.name.trim() || form.registrationNo.trim().toUpperCase(), busType: form.busType as CoachType },
      { onSuccess: onClose },
    )

  const fieldErrorShown = ['registrationNo', 'busType', 'layoutId'].some((x) => fe(x))

  return (
    <Modal
      title={bus ? s.editBus : s.addBus}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {c.cancel}
          </Button>
          <Button onClick={submit} disabled={save.isPending}>
            {save.isPending ? k.saving : c.save}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
        className="space-y-4"
      >
        <FormGrid cols={2}>
          <TextField label={s.busName} hint={s.busNameHint} value={form.name} onChange={(v) => set('name', v)} />
          <TextField
            label={s.regNo}
            hint={s.regNoHint}
            required
            value={form.registrationNo}
            error={fe('registrationNo')}
            onChange={(v) => set('registrationNo', v.toUpperCase())}
          />
          <SelectField<CoachType>
            label={s.coachType}
            hint={s.coachTypeHint}
            required
            value={form.busType}
            placeholder
            error={fe('busType')}
            onChange={(v) => set('busType', v)}
            options={COACH_TYPES.map((t) => ({ value: t, label: k[`busType_${t}`] }))}
          />
          <div>
            <SelectField<string>
              label={s.seatLayout}
              required
              value={form.layoutId}
              placeholder
              error={fe('layoutId')}
              onChange={(v) => set('layoutId', v)}
              options={(layouts.data ?? []).map((l) => ({ value: l.id, label: s.layoutOption(l.name, f.num(l.seats.length)) }))}
            />
            {form.busType === 'DOUBLE_DECK_SLEEPER' && layouts.data?.find((l) => l.id === form.layoutId)?.decks !== 2 && form.layoutId && (
              <p className="mt-1 text-xs text-amber-700">{s.layoutDeckMismatch}</p>
            )}
            <Link to={to.setupLayouts('new')} className="mt-1 inline-block text-xs text-emerald-700 hover:underline">
              {s.createLayoutLink}
            </Link>
          </div>
        </FormGrid>
        <ToggleField label={s.busActive} value={form.active} onChange={(v) => set('active', v)} />
        {save.error && !fieldErrorShown ? <SetupErrorText error={save.error} /> : null}
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  )
}
