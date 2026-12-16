import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import {
  createSchedule,
  deleteSchedule,
  isoDayOfWeek,
  listBuses,
  listRoutes,
  listSchedules,
  previewTrips,
  setScheduleActive,
  setupQk,
  updateSchedule,
  type DayOfWeek,
  type GeneratedTripPreview,
  type ScheduleInput,
  type SetupBus,
  type SetupRoute,
  type TripSchedule,
} from '../../../api/fake/setup'
import { todayDhaka } from '../../../api/format'
import type { CoachType as BusType } from '../../../api/fake/setup'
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
  TimeField,
  ToggleField,
  setupSharedStrings,
  useFieldError,
  useSetupMutation,
  type Column,
} from '../../setup-shared'
import { DayChips, DaysSummary } from '../components/DayChips'
import { routeMinutes, toMinutes, useClock } from '../lib/time'
import { setupFleetStrings } from '../strings'

const PREVIEW_DAYS = 7
const WEEK = 7 * 1440

function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Lookups + display names shared by the table, the form and the preview. */
function useLookups() {
  const { lang } = useI18n()
  const s = useStrings(setupFleetStrings)
  const routes = useQuery({ queryKey: setupQk.routes(), queryFn: listRoutes })
  const buses = useQuery({ queryKey: setupQk.buses(), queryFn: listBuses })
  return useMemo(() => {
    const routeById = new Map((routes.data ?? []).map((r) => [r.id, r]))
    const busById = new Map((buses.data ?? []).map((b) => [b.id, b]))
    return {
      routes: routes.data ?? [],
      buses: buses.data ?? [],
      routeById,
      busById,
      error: routes.error ?? buses.error,
      routeName: (id: string) => {
        const r = routeById.get(id)
        return r ? (lang === 'bn' && r.nameBn ? r.nameBn : r.name) : s.unknownRoute
      },
      stopName: (r: SetupRoute | undefined, last = true) => {
        const st = last ? r?.stops[r.stops.length - 1] : r?.stops[0]
        return st ? (lang === 'bn' && st.nameBn ? st.nameBn : st.name) : ''
      },
      busName: (id: string) => busById.get(id)?.name ?? s.unknownBus,
      duration: (routeId: string) => routeMinutes(routeById.get(routeId)),
    }
  }, [routes.data, buses.data, routes.error, buses.error, lang, s])
}

/** Does another schedule use the same bus at an overlapping time on a shared day? (weekly cycle, overnight trips included) */
function findFormConflict(form: ScheduleInput, editingId: string | null, schedules: TripSchedule[], duration: (routeId: string) => number) {
  const intervals = (x: ScheduleInput) =>
    x.daysOfWeek.map((d) => {
      const start = (d - 1) * 1440 + toMinutes(x.departureTime)
      return [start, start + Math.max(1, duration(x.routeId))] as const
    })
  const mine = intervals(form)
  return schedules.find(
    (o) =>
      o.id !== editingId &&
      o.active &&
      o.busId === form.busId &&
      intervals(o).some(([b1, b2]) => mine.some(([a1, a2]) => [-WEEK, 0, WEEK].some((sh) => a1 < b2 + sh && b1 + sh < a2))),
  )
}

/** /setup/schedule: recurring trip schedules + preview of the trips they generate in the next 7 days. */
export function SetupSchedulePage() {
  const s = useStrings(setupFleetStrings)
  const k = useStrings(setupSharedStrings)
  const clk = useClock()
  const look = useLookups()
  const schedules = useQuery({ queryKey: setupQk.schedules(), queryFn: listSchedules })
  const [editing, setEditing] = useState<TripSchedule | 'new' | null>(null)
  const [confirm, setConfirm] = useState<{ kind: 'deactivate' | 'delete'; schedule: TripSchedule } | null>(null)
  const toggle = useSetupMutation(({ id, active }: { id: string; active: boolean }) => setScheduleActive(id, active))
  const del = useSetupMutation((id: string) => deleteSchedule(id))

  const columns: Column<TripSchedule>[] = [
    {
      key: 'time',
      header: s.colDeparture,
      render: (x) => {
        const dep = toMinutes(x.departureTime)
        return (
          <span className="whitespace-nowrap">
            <span className="font-semibold text-slate-900">{clk.clock(dep)}</span>
            <span className="mx-1 text-slate-400">→</span>
            <span className="text-slate-600">{clk.clock(dep + look.duration(x.routeId))}</span>
          </span>
        )
      },
    },
    {
      key: 'route',
      header: s.colRoute,
      render: (x) => (
        <span>
          {look.routeName(x.routeId)}
          {look.routeById.get(x.routeId)?.active === false && <span className="ml-1 text-xs text-amber-700">{s.routeInactiveTag}</span>}
        </span>
      ),
    },
    { key: 'days', header: s.colDays, render: (x) => <DaysSummary days={x.daysOfWeek} /> },
    {
      key: 'bus',
      header: s.colBus,
      render: (x) => {
        const b = look.busById.get(x.busId)
        return (
          <span>
            <span className="font-medium">{look.busName(x.busId)}</span>
            {b && <span className="ml-1 text-xs text-slate-500">{k[`busType_${b.busType}`]}</span>}
            {b && !b.active && <span className="ml-1 text-xs text-amber-700">{s.busInactiveTag}</span>}
          </span>
        )
      },
    },
    { key: 'active', header: s.colStatus, render: (x) => <ActivePill active={x.active} /> },
    {
      key: 'actions',
      header: k.actions,
      align: 'right',
      render: (x) => (
        <span className="inline-flex gap-1" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="ghost" onClick={() => setEditing(x)}>
            {k.edit}
          </Button>
          {x.active ? (
            <Button size="sm" variant="ghost" onClick={() => setConfirm({ kind: 'deactivate', schedule: x })}>
              {s.deactivate}
            </Button>
          ) : (
            <Button size="sm" variant="ghost" disabled={toggle.isPending} onClick={() => toggle.mutate({ id: x.id, active: true })}>
              {s.activate}
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            className="text-red-700 hover:bg-red-50"
            onClick={() => {
              del.reset()
              setConfirm({ kind: 'delete', schedule: x })
            }}
          >
            {k.delete}
          </Button>
        </span>
      ),
    },
  ]

  return (
    <SetupPage
      title={s.scheduleTitle}
      description={s.scheduleDesc}
      actions={<Button onClick={() => setEditing('new')}>+ {s.addSchedule}</Button>}
    >
      <SetupSection title={s.schedulesSection}>
        {schedules.error || look.error ? <SetupErrorText error={schedules.error ?? look.error} className="mb-3" /> : null}
        <SetupErrorText error={toggle.error} className="mb-3" />
        <DataTable
          rows={schedules.data}
          loading={schedules.isLoading}
          columns={columns}
          rowKey={(x) => x.id}
          empty={s.schedulesEmpty}
          inactive={(x) => !x.active}
          onRowClick={(x) => setEditing(x)}
        />
      </SetupSection>

      <TripPreview
        schedules={schedules.data ?? []}
        onOpenSchedule={(id) => {
          const x = schedules.data?.find((y) => y.id === id)
          if (x) setEditing(x)
        }}
      />

      {editing && (
        <ScheduleModal schedule={editing === 'new' ? null : editing} schedules={schedules.data ?? []} onClose={() => setEditing(null)} />
      )}

      {confirm?.kind === 'deactivate' && (
        <ConfirmDialog
          title={s.deactivateScheduleTitle}
          body={s.deactivateScheduleBody}
          confirmLabel={s.deactivate}
          busy={toggle.isPending}
          onCancel={() => setConfirm(null)}
          onConfirm={() => toggle.mutate({ id: confirm.schedule.id, active: false }, { onSuccess: () => setConfirm(null) })}
        />
      )}
      {confirm?.kind === 'delete' && (
        <ConfirmDialog
          title={s.deleteScheduleTitle}
          danger
          confirmLabel={k.delete}
          busy={del.isPending}
          body={
            <div className="space-y-2">
              <p className="font-medium">
                {clk.hhmm(confirm.schedule.departureTime)} · {look.routeName(confirm.schedule.routeId)} · {look.busName(confirm.schedule.busId)}
              </p>
              <p>{s.deleteScheduleBody}</p>
              <SetupErrorText error={del.error} />
            </div>
          }
          onCancel={() => setConfirm(null)}
          onConfirm={() => del.mutate(confirm.schedule.id, { onSuccess: () => setConfirm(null) })}
        />
      )}
    </SetupPage>
  )
}

type ScheduleForm = {
  routeId: string
  departureTime: string
  daysOfWeek: DayOfWeek[]
  coachType: BusType | ''
  busId: string
  active: boolean
}

function ScheduleModal({ schedule, schedules, onClose }: { schedule: TripSchedule | null; schedules: TripSchedule[]; onClose: () => void }) {
  const s = useStrings(setupFleetStrings)
  const k = useStrings(setupSharedStrings)
  const c = useStrings(common)
  const clk = useClock()
  const look = useLookups()
  const [form, setForm] = useState<ScheduleForm>(() =>
    schedule
      ? {
          routeId: schedule.routeId,
          departureTime: schedule.departureTime,
          daysOfWeek: schedule.daysOfWeek,
          coachType: look.busById.get(schedule.busId)?.busType ?? '',
          busId: schedule.busId,
          active: schedule.active,
        }
      : { routeId: look.routes.length === 1 ? look.routes[0].id : '', departureTime: '', daysOfWeek: [1, 2, 3, 4, 5, 6, 7], coachType: '', busId: '', active: true },
  )
  const save = useSetupMutation((input: ScheduleInput) => (schedule ? updateSchedule(schedule.id, input) : createSchedule(input)))
  const fe = useFieldError(save.error)
  const set = <K extends keyof ScheduleForm>(key: K, v: ScheduleForm[K]) => setForm((x) => ({ ...x, [key]: v }))

  const input: ScheduleInput = { routeId: form.routeId, departureTime: form.departureTime, daysOfWeek: form.daysOfWeek, busId: form.busId, active: form.active }
  const route = look.routeById.get(form.routeId)
  const dur = routeMinutes(route)
  const conflict =
    form.busId && form.routeId && form.departureTime && form.active ? findFormConflict(input, schedule?.id ?? null, schedules, look.duration) : undefined

  const busOptions = look.buses
    .filter((b) => !form.coachType || b.busType === form.coachType)
    .map((b: SetupBus) => ({
      value: b.id,
      label: `${s.busOption(b.name, b.registrationNo, k[`busType_${b.busType}`])}${b.active ? '' : ` ${s.busInactiveTag}`}`,
    }))

  const fieldErrorShown = ['routeId', 'departureTime', 'daysOfWeek', 'busId'].some((x) => fe(x))

  return (
    <Modal
      wide
      title={schedule ? s.editSchedule : s.addSchedule}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {c.cancel}
          </Button>
          <Button onClick={() => save.mutate(input, { onSuccess: onClose })} disabled={save.isPending}>
            {save.isPending ? k.saving : c.save}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <FormGrid cols={2}>
          <SelectField<string>
            label={s.route}
            required
            placeholder
            value={form.routeId}
            error={fe('routeId')}
            onChange={(v) => set('routeId', v)}
            options={look.routes.map((r) => ({
              value: r.id,
              label: `${look.routeName(r.id)}${r.active ? '' : ` ${s.routeInactiveTag}`}`,
            }))}
          />
          <div>
            <TimeField
              label={s.departureTime}
              hint={s.departureHint}
              required
              value={form.departureTime}
              error={fe('departureTime')}
              onChange={(v) => set('departureTime', v)}
            />
            {route && form.departureTime && (
              <p className="mt-1 text-xs font-medium text-emerald-800">
                {clk.hhmm(form.departureTime)} →{' '}
                {s.arrivalInfo(look.stopName(route), clk.clock(toMinutes(form.departureTime) + dur), clk.duration(dur))}
              </p>
            )}
          </div>
        </FormGrid>

        <DayChips value={form.daysOfWeek} onChange={(v) => set('daysOfWeek', v)} error={fe('daysOfWeek')} />

        <FormGrid cols={2}>
          <SelectField<BusType>
            label={s.filterCoachType}
            value={form.coachType}
            placeholder={s.anyCoachType}
            onChange={(v) => {
              const keep = look.busById.get(form.busId)
              setForm((x) => ({ ...x, coachType: v, busId: keep && (!v || keep.busType === v) ? x.busId : '' }))
            }}
            options={[
              { value: 'NON_AC', label: k.busType_NON_AC },
              { value: 'AC', label: k.busType_AC },
            ]}
          />
          <SelectField<string>
            label={s.bus}
            required
            placeholder
            value={form.busId}
            error={fe('busId')}
            onChange={(v) => set('busId', v)}
            options={busOptions}
          />
        </FormGrid>

        <ToggleField label={s.scheduleActive} value={form.active} onChange={(v) => set('active', v)} />

        {conflict && (
          <p className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {s.formConflict(look.busName(form.busId), `${clk.hhmm(conflict.departureTime)} · ${look.routeName(conflict.routeId)}`)}
          </p>
        )}
        {save.error && !fieldErrorShown ? <SetupErrorText error={save.error} /> : null}
      </div>
    </Modal>
  )
}

interface PreviewRow extends GeneratedTripPreview {
  dayIndex: number
  start: number
  end: number
  conflictWith: PreviewRow | null
  conflict: boolean
}

function TripPreview({ schedules, onOpenSchedule }: { schedules: TripSchedule[]; onOpenSchedule: (scheduleId: string) => void }) {
  const s = useStrings(setupFleetStrings)
  const k = useStrings(setupSharedStrings)
  const f = useFormat()
  const clk = useClock()
  const look = useLookups()
  const from = todayDhaka()
  const preview = useQuery({ queryKey: setupQk.schedulePreview(from, PREVIEW_DAYS), queryFn: () => previewTrips(from, PREVIEW_DAYS) })

  const rows = useMemo<PreviewRow[]>(() => {
    const base = (preview.data ?? []).map((t) => {
      const dayIndex = Math.round((Date.parse(`${t.date}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000)
      const start = dayIndex * 1440 + toMinutes(t.departureTime)
      return { ...t, dayIndex, start, end: start + Math.max(1, look.duration(t.routeId)), conflictWith: null as PreviewRow | null, conflict: false }
    })
    // same bus on two overlapping trips, also across midnight (the store only checks within one day)
    for (const a of base) {
      const other = base.find((b) => b !== a && b.busId === a.busId && a.start < b.end && b.start < a.end)
      a.conflictWith = other ?? null
      a.conflict = !!other || a.busConflict
    }
    return base
  }, [preview.data, from, look])

  const days = Array.from({ length: PREVIEW_DAYS }, (_, i) => addDays(from, i))
  const conflicts = rows.filter((r) => r.conflict).length
  const activeCount = schedules.filter((x) => x.active).length

  return (
    <SetupSection
      title={s.previewTitle}
      actions={
        preview.data && (
          <span className="flex gap-2 text-sm">
            <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700">{s.previewTotal(f.num(rows.length))}</span>
            <span
              className={`rounded-full px-3 py-1 font-medium ${conflicts ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'}`}
            >
              {conflicts ? s.previewConflicts(f.num(conflicts)) : s.previewNoConflicts}
            </span>
          </span>
        )
      }
    >
      <p className="mb-3 text-sm text-slate-500">{s.previewHint}</p>
      {preview.error ? <SetupErrorText error={preview.error} /> : null}
      {preview.isLoading && <p className="py-6 text-center text-slate-400">...</p>}
      {preview.data && (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {days.map((date, i) => {
            const dayRows = rows.filter((r) => r.date === date)
            const dayConflict = dayRows.some((r) => r.conflict)
            return (
              <div key={date} className={`rounded-lg border ${dayConflict ? 'border-red-300' : 'border-slate-200'} bg-white`}>
                <div className={`flex items-baseline gap-2 rounded-t-lg px-3 py-2 ${dayConflict ? 'bg-red-50' : 'bg-slate-50'}`}>
                  <span className="font-semibold text-slate-900">{k[`day${isoDayOfWeek(date)}`]}</span>
                  <span className="text-sm text-slate-600">{f.date(`${date}T06:00:00Z`)}</span>
                  {i < 2 && <span className="rounded bg-emerald-100 px-1.5 text-xs text-emerald-800">{i === 0 ? s.today : s.tomorrow}</span>}
                  <span className="ml-auto text-xs text-slate-500">{s.previewTotal(f.num(dayRows.length))}</span>
                </div>
                {dayRows.length === 0 ? (
                  <p className="px-3 py-4 text-center text-sm text-slate-400">{activeCount ? s.previewEmptyDay : s.schedulesEmpty}</p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {dayRows.map((t) => {
                      const bus = look.busById.get(t.busId)
                      return (
                        <li key={`${t.scheduleId}-${t.date}`}>
                          <button
                            type="button"
                            title={s.clickToEdit}
                            onClick={() => onOpenSchedule(t.scheduleId)}
                            className={`w-full px-3 py-2 text-left text-sm hover:bg-emerald-50 ${t.conflict ? 'bg-red-50/60' : ''}`}
                          >
                            <span className="flex flex-wrap items-baseline gap-x-2">
                              <span className="font-semibold tabular-nums text-slate-900">{clk.hhmm(t.departureTime)}</span>
                              <span className="text-slate-600">{look.routeName(t.routeId)}</span>
                              {t.conflict && (
                                <span className="rounded bg-red-600 px-1.5 text-xs font-semibold text-white">{s.conflict}</span>
                              )}
                            </span>
                            <span className="mt-0.5 block text-xs text-slate-500">
                              {look.busName(t.busId)}
                              {bus && ` · ${bus.registrationNo} · ${k[`busType_${bus.busType}`]}`}
                              {' · '}→ {clk.clock(toMinutes(t.departureTime) + look.duration(t.routeId))}
                            </span>
                            {t.conflict && (
                              <span className="mt-0.5 block text-xs font-medium text-red-700">
                                {t.conflictWith
                                  ? s.conflictWith(
                                      `${t.conflictWith.dayIndex !== t.dayIndex ? `${k[`day${isoDayOfWeek(t.conflictWith.date)}`]} ` : ''}${clk.hhmm(t.conflictWith.departureTime)}`,
                                      look.routeName(t.conflictWith.routeId),
                                    )
                                  : s.conflictGeneric}
                              </span>
                            )}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            )
          })}
        </div>
      )}
    </SetupSection>
  )
}
