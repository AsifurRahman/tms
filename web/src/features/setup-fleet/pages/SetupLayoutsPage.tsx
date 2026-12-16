import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import {
  createLayout,
  deleteLayout,
  listBuses,
  listLayouts,
  setupQk,
  updateLayout,
  type SeatLayout,
  type SetupBus,
} from '../../../api/fake/setup'
import { common } from '../../../i18n/common'
import { useStrings } from '../../../i18n/strings'
import { useFormat } from '../../../i18n/useFormat'
import { to } from '../../../routes'
import {
  Button,
  ConfirmDialog,
  DataTable,
  NumberField,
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
import { SeatGrid, SeatLegend } from '../components/SeatGrid'
import {
  MAX_COLS,
  MAX_ROWS,
  TEMPLATES,
  badForDeck,
  berthCount,
  deckPrefix,
  fromLayout,
  fromTemplate,
  labelProblems,
  patternOf,
  relabel,
  relabelAll,
  setDecks,
  toLayoutInput,
  totalSeats,
  type Grid,
  type TemplateId,
} from '../lib/layoutGrid'
import { setupFleetStrings } from '../strings'

/** "২+২ · শেষ সারি ৫" for a grid. */
function usePatternText() {
  const s = useStrings(setupFleetStrings)
  const f = useFormat()
  return (grids: Grid[]) => {
    const p = patternOf(grids[0] ?? [])
    const tags = [grids.length === 2 ? s.decksTag : '', berthCount(grids) > 0 ? s.berthTag : ''].filter(Boolean)
    const base = p ? f.digits(`${p.left}+${p.right}`) : s.customPattern
    const withLast = p?.lastRow ? `${base} · ${s.lastRowFullTag(f.digits(String(p.lastRow)))}` : base
    return [withLast, ...tags].join(' · ')
  }
}

/** /setup/layouts?layout= : list of seat layouts, or the designer for one layout (?layout=<id> or ?layout=new). */
export function SetupLayoutsPage() {
  const s = useStrings(setupFleetStrings)
  const [params] = useSearchParams()
  const layoutParam = params.get('layout')
  const layouts = useQuery({ queryKey: setupQk.layouts(), queryFn: listLayouts })
  const buses = useQuery({ queryKey: setupQk.buses(), queryFn: listBuses })
  const navigate = useNavigate()
  const canEdit = useCanEditSetup()

  if (layoutParam) {
    const existing = layouts.data?.find((l) => l.id === layoutParam)
    const loading = layoutParam !== 'new' && !layouts.data
    const blockedNew = layoutParam === 'new' && !canEdit
    return (
      <SetupPage
        title={layoutParam === 'new' ? s.designerNew : s.designerEdit(existing?.name ?? '...')}
        description={s.layoutsDesc}
        actions={
          <Link to={to.setupLayouts()} className="text-sm text-emerald-700 hover:underline">
            ← {s.allLayouts}
          </Link>
        }
      >
        {loading && <SetupSection>...</SetupSection>}
        {layouts.error && <SetupErrorText error={layouts.error} />}
        {!loading && (blockedNew || (layoutParam !== 'new' && !existing)) && (
          <SetupSection>
            <p className="text-slate-600">{s.layoutNotFound}</p>
          </SetupSection>
        )}
        {!loading && !blockedNew && (layoutParam === 'new' || existing) && (
          <LayoutDesigner
            key={layoutParam}
            layout={existing ?? null}
            usedBy={(buses.data ?? []).filter((b) => b.layoutId === layoutParam)}
          />
        )}
      </SetupPage>
    )
  }

  return (
    <SetupPage
      title={s.layoutsTitle}
      description={s.layoutsDesc}
      actions={canEdit ? <Button onClick={() => navigate(to.setupLayouts('new'))}>+ {s.newLayout}</Button> : undefined}
    >
      <LayoutList layouts={layouts.data} loading={layouts.isLoading} error={layouts.error} buses={buses.data ?? []} />
    </SetupPage>
  )
}

function LayoutList({
  layouts,
  loading,
  error,
  buses,
}: {
  layouts: SeatLayout[] | undefined
  loading: boolean
  error: unknown
  buses: SetupBus[]
}) {
  const s = useStrings(setupFleetStrings)
  const k = useStrings(setupSharedStrings)
  const f = useFormat()
  const navigate = useNavigate()
  const patternText = usePatternText()
  const canEdit = useCanEditSetup()
  const del = useSetupMutation((id: string) => deleteLayout(id))
  const [toDelete, setToDelete] = useState<SeatLayout | null>(null)
  const grids = useMemo(() => new Map((layouts ?? []).map((l) => [l.id, fromLayout(l)])), [layouts])
  const usedCount = (id: string) => buses.filter((b) => b.layoutId === id).length

  const columns: Column<SeatLayout>[] = [
    {
      key: 'preview',
      header: s.colPreview,
      render: (l) => (
        <span className="flex items-start gap-1">
          {(grids.get(l.id) ?? []).map((g, i) => (
            <SeatGrid key={i} grid={g} size="sm" />
          ))}
        </span>
      ),
    },
    { key: 'name', header: s.colLayoutName, render: (l) => <span className="font-medium text-slate-900">{l.name}</span> },
    { key: 'pattern', header: s.colPattern, render: (l) => patternText(grids.get(l.id) ?? []) },
    { key: 'seats', header: s.colSeats, align: 'right', render: (l) => <span className="tabular-nums">{f.num(l.seats.length)}</span> },
    {
      key: 'used',
      header: s.colUsedBy,
      render: (l) => {
        const n = usedCount(l.id)
        return n ? s.usedByBuses(f.num(n)) : <span className="text-slate-400">{s.notUsed}</span>
      },
    },
    {
      key: 'actions',
      header: k.actions,
      align: 'right',
      render: (l) => (
        <span className="inline-flex gap-1" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="ghost" onClick={() => navigate(to.setupLayouts(l.id))}>
            {s.openDesigner}
          </Button>
          {canEdit && (
            <Button
              size="sm"
              variant="ghost"
              className="text-red-700 hover:bg-red-50"
              onClick={() => {
                del.reset()
                setToDelete(l)
              }}
            >
              {k.delete}
            </Button>
          )}
        </span>
      ),
    },
  ]

  return (
    <SetupSection>
      {error ? <SetupErrorText error={error} /> : null}
      <DataTable
        rows={layouts}
        loading={loading}
        columns={columns}
        rowKey={(l) => l.id}
        empty={s.layoutsEmpty}
        onRowClick={(l) => navigate(to.setupLayouts(l.id))}
      />
      {toDelete && (
        <ConfirmDialog
          title={s.deleteLayoutTitle(toDelete.name)}
          danger
          busy={del.isPending || usedCount(toDelete.id) > 0}
          confirmLabel={k.delete}
          body={
            <div className="space-y-2">
              {usedCount(toDelete.id) > 0 ? (
                <p className="rounded bg-amber-50 px-3 py-2 text-amber-900">{s.deleteLayoutInUse(f.num(usedCount(toDelete.id)))}</p>
              ) : (
                <p>{s.deleteLayoutBody}</p>
              )}
              <SetupErrorText error={del.error} />
            </div>
          }
          onCancel={() => setToDelete(null)}
          onConfirm={() => del.mutate(toDelete.id, { onSuccess: () => setToDelete(null) })}
        />
      )}
    </SetupSection>
  )
}

function guessTemplate(grids: Grid[]): TemplateId {
  if (grids.length === 2) return 'DD'
  const p = patternOf(grids[0])
  if (berthCount(grids) > 0) return p?.left === 1 && p.right === 1 ? '1+1' : '1+2B'
  if (p?.left === 2 && p.right === 1) return '2+1'
  if (p?.left === 1 && p.right === 1) return '1+1'
  return '2+2'
}

function addRowTo(grid: Grid): Grid {
  const backBench = grid.length > 1 && grid[grid.length - 1].filter((c) => c.kind === 'seat').length > grid[0].filter((c) => c.kind === 'seat').length
  const copy = grid[0].map((cell) => ({ ...cell, custom: false }))
  return backBench ? [...grid.slice(0, -1), copy, grid[grid.length - 1]] : [...grid, copy]
}

function removeRowFrom(grid: Grid): Grid {
  const backBench = grid.length > 2 && grid[grid.length - 1].filter((c) => c.kind === 'seat').length > grid[0].filter((c) => c.kind === 'seat').length
  return backBench ? [...grid.slice(0, -2), grid[grid.length - 1]] : grid.slice(0, -1)
}

function LayoutDesigner({ layout, usedBy }: { layout: SeatLayout | null; usedBy: SetupBus[] }) {
  const s = useStrings(setupFleetStrings)
  const c = useStrings(common)
  const k = useStrings(setupSharedStrings)
  const f = useFormat()
  const navigate = useNavigate()
  const location = useLocation()
  const patternText = usePatternText()
  const canEdit = useCanEditSetup()

  const initialGrids = useMemo(() => (layout ? fromLayout(layout) : fromTemplate('2+2', 10, false)), [layout])
  const [grids, setGrids] = useState<Grid[]>(initialGrids)
  const [deck, setDeck] = useState(0)
  const [name, setName] = useState(layout?.name ?? `2+2 ${totalSeats(initialGrids)}`)
  const [nameTouched, setNameTouched] = useState(!!layout)
  const [template, setTemplate] = useState<TemplateId>(() => guessTemplate(initialGrids))
  const [rows, setRows] = useState<number | null>(initialGrids[0].length)
  const [fullLastRow, setFullLastRow] = useState(() => !!patternOf(initialGrids[0])?.lastRow)
  const [touched, setTouched] = useState(!!layout) // grid edited by hand (or loaded): template changes then need "Apply"
  const [dirty, setDirty] = useState(false)
  const [mode, setMode] = useState<'toggle' | 'labels'>('toggle')
  const [confirmApply, setConfirmApply] = useState(false)
  const [confirmDeck, setConfirmDeck] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  const [justSaved, setJustSaved] = useState(!!(location.state as { saved?: boolean } | null)?.saved)

  const save = useSetupMutation((input: ReturnType<typeof toLayoutInput>) =>
    layout ? updateLayout(layout.id, input) : createLayout(input),
  )
  const fe = useFieldError(save.error)

  const activeDeck = Math.min(deck, grids.length - 1)
  const grid = grids[activeDeck]
  const count = totalSeats(grids)
  const problems = useMemo(() => labelProblems(grids), [grids])
  const badHere = useMemo(() => badForDeck(problems.bad, activeDeck), [problems, activeDeck])
  const width = grid[0]?.length ?? 0
  const gridMode = canEdit ? mode : 'view'

  const autoName = (t: TemplateId, g: Grid[]) => `${TEMPLATES[t].name} ${totalSeats(g)}`

  const change = (gs: Grid[], byHand = true) => {
    setGrids(gs)
    setDirty(true)
    setJustSaved(false)
    setLocalError(null)
    if (byHand) setTouched(true)
    if (!nameTouched) setName(autoName(template, gs))
  }
  /** change only the deck being shown */
  const changeDeck = (fn: (g: Grid) => Grid) => change(grids.map((g, i) => (i === activeDeck ? fn(g) : g)))
  /** change every deck the same way (rows, columns) */
  const changeAll = (fn: (g: Grid) => Grid) => change(relabelAll(grids.map(fn)))

  const applyTemplate = (t = template, r = rows, full = fullLastRow) => {
    const n = Math.min(MAX_ROWS, Math.max(1, r ?? 1))
    const g = fromTemplate(t, n, full)
    setGrids(g)
    setDeck(0)
    setDirty(true)
    setJustSaved(false)
    setTouched(false)
    setLocalError(null)
    if (!nameTouched) setName(autoName(t, g))
  }

  /** template controls: apply right away while the grid is untouched */
  const onTemplateControls = (t: TemplateId, r: number | null, full: boolean) => {
    setTemplate(t)
    setRows(r)
    setFullLastRow(full)
    if (!touched && r && r >= 1 && r <= MAX_ROWS) applyTemplate(t, r, full)
  }

  const cycle = (r: number, ci: number) => {
    changeDeck((g) =>
      relabel(
        g.map((row, ri) =>
          row.map((cell, cj) => {
            if (ri !== r || cj !== ci) return cell
            // seat -> berth -> aisle -> empty -> seat (a seat may also go in an aisle cell: aisle -> empty -> seat)
            if (cell.kind === 'seat' && !cell.berth) return { ...cell, berth: true, custom: false }
            if (cell.kind === 'seat') return { kind: 'aisle' as const, label: '', custom: false }
            if (cell.kind === 'aisle') return { kind: 'empty' as const, label: '', custom: false }
            return { kind: 'seat' as const, label: '', custom: false, berth: false }
          }),
        ),
        deckPrefix(activeDeck),
      ),
    )
  }

  const setLabel = (r: number, ci: number, label: string) =>
    changeDeck((g) => g.map((row, ri) => row.map((cell, cj) => (ri === r && cj === ci ? { ...cell, label, custom: true } : cell))))

  const renumber = () => change(relabelAll(grids.map((g) => g.map((row) => row.map((cell) => ({ ...cell, custom: false }))))))

  const addRow = () => {
    if (grid.length >= MAX_ROWS) return
    changeAll(addRowTo)
    setRows(grid.length + 1)
  }
  const removeRow = () => {
    if (grid.length <= 1) return
    changeAll(removeRowFrom)
    setRows(removeRowFrom(grid).length)
  }
  const addCol = () => {
    if (width >= MAX_COLS + 1) return
    changeAll((g) => g.map((row) => [...row, { kind: 'seat' as const, label: '', custom: false, berth: row.some((x) => x.berth) }]))
  }
  const removeCol = () => {
    if (width <= 1) return
    changeAll((g) => g.map((row) => row.slice(0, -1)))
  }

  const onTwoDecks = (on: boolean) => {
    if (on) {
      change(setDecks(grids, 2))
      setDeck(1)
    } else if (totalSeats(grids.slice(1)) > 0) setConfirmDeck(true)
    else removeUpperDeck()
  }
  const removeUpperDeck = () => {
    change(setDecks(grids, 1))
    setDeck(0)
    setConfirmDeck(false)
  }

  const onSave = () => {
    setLocalError(null)
    if (count === 0 || problems.bad.size > 0) {
      setLocalError(problems.duplicates.length ? s.duplicateLabels(problems.duplicates.join(', ')) : s.badLabels)
      if (count > 0) setMode('labels')
      return
    }
    const input = toLayoutInput(name, grids)
    if (input.cols > MAX_COLS) {
      setLocalError(s.gridTooWide)
      return
    }
    save.mutate(input, {
      onSuccess: (saved) => {
        setDirty(false)
        setJustSaved(true)
        if (!layout) navigate(to.setupLayouts(saved.id), { replace: true, state: { saved: true } })
      },
    })
  }

  const tplButtons: { id: TemplateId; label: string; desc: string }[] = [
    { id: '2+2', label: s.tpl_2_2, desc: s.tpl_2_2_desc },
    { id: '2+1', label: s.tpl_2_1, desc: s.tpl_2_1_desc },
    { id: '1+1', label: s.tpl_1_1, desc: s.tpl_1_1_desc },
    { id: '1+2B', label: s.tpl_1_2b, desc: s.tpl_1_2b_desc },
    { id: 'DD', label: s.tpl_dd, desc: s.tpl_dd_desc },
  ]
  const berths = berthCount(grids)

  return (
    <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
      {/* left: name + template */}
      <div className="space-y-4">
        {!canEdit && <p className="rounded bg-slate-100 px-3 py-2 text-sm text-slate-700">{s.viewOnlyLayout}</p>}
        <SetupSection>
          <div className="space-y-4">
            <TextField
              label={s.layoutName}
              hint={s.layoutNameHint}
              required
              disabled={!canEdit}
              value={name}
              error={fe('name')}
              onChange={(v) => {
                setName(v)
                setNameTouched(true)
                setDirty(true)
                setJustSaved(false)
              }}
            />
            {canEdit && (
              <>
                <div>
                  <span className="text-sm text-slate-700">{s.template}</span>
                  <div className="mt-1 grid grid-cols-3 gap-2">
                    {tplButtons.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onTemplateControls(t.id, touched ? rows : TEMPLATES[t.id].rows, fullLastRow)}
                        className={`rounded-lg border-2 px-2 py-2 text-center transition ${template === t.id ? 'border-emerald-600 bg-emerald-50' : 'border-slate-200 bg-white hover:border-emerald-300'}`}
                      >
                        <span className="block font-semibold">{t.label}</span>
                        <span className="block text-[11px] leading-tight text-slate-500">{t.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <NumberField
                  label={s.rows}
                  value={rows}
                  min={1}
                  max={MAX_ROWS}
                  error={fe('rows')}
                  onChange={(v) => onTemplateControls(template, v, fullLastRow)}
                />
                <label className="flex items-start gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 accent-emerald-700"
                    checked={fullLastRow}
                    disabled={TEMPLATES[template].left + TEMPLATES[template].right < 2}
                    onChange={(e) => onTemplateControls(template, rows, e.target.checked)}
                  />
                  <span>{s.lastRowFull}</span>
                </label>
                <ToggleField label={s.twoDecks} hint={s.twoDecksHint} value={grids.length === 2} onChange={onTwoDecks} />
                {touched ? (
                  <Button variant="secondary" className="w-full" onClick={() => setConfirmApply(true)} disabled={!rows || rows < 1 || rows > MAX_ROWS}>
                    {s.applyTemplate}
                  </Button>
                ) : (
                  <p className="text-xs text-slate-500">{s.templateAutoHint}</p>
                )}
              </>
            )}
          </div>
        </SetupSection>

        <SetupSection>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg bg-emerald-50 p-3">
              <dt className="text-emerald-800">{s.seatCount}</dt>
              <dd className="text-2xl font-bold tabular-nums text-emerald-900">{f.num(count)}</dd>
              {berths > 0 && <dd className="text-xs text-emerald-800">{s.berthsN(f.num(berths))}</dd>}
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <dt className="text-slate-600">{s.patternLabel}</dt>
              <dd className="text-lg font-semibold text-slate-900">{patternText(grids)}</dd>
            </div>
          </dl>
          {layout && canEdit && <p className="mt-3 rounded bg-sky-50 px-3 py-2 text-xs text-sky-900">{s.versionNote}</p>}
          {usedBy.length > 0 && (
            <p className="mt-3 rounded bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {s.inUseWarning(f.num(usedBy.length))} <span className="font-medium">{usedBy.map((b) => b.name).join(', ')}</span>
            </p>
          )}
        </SetupSection>
      </div>

      {/* right: grid editor */}
      <SetupSection>
        {grids.length === 2 && (
          <div className="mb-3 inline-flex rounded-lg border border-slate-300 p-0.5 text-sm">
            {grids.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setDeck(i)}
                className={`rounded-md px-3 py-1.5 ${activeDeck === i ? 'bg-indigo-700 font-semibold text-white' : 'text-slate-700 hover:bg-slate-50'}`}
              >
                {i === 0 ? s.deckLower : s.deckUpper}
              </button>
            ))}
          </div>
        )}
        {canEdit && (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-slate-300 p-0.5 text-sm">
                {(['toggle', 'labels'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={`rounded-md px-3 py-1.5 ${mode === m ? 'bg-emerald-700 font-semibold text-white' : 'text-slate-700 hover:bg-slate-50'}`}
                  >
                    {m === 'toggle' ? s.modeToggle : s.modeLabels}
                  </button>
                ))}
              </div>
              <span className="flex-1" />
              <Button size="sm" variant="secondary" onClick={removeRow} disabled={grid.length <= 1}>
                {s.removeRow}
              </Button>
              <Button size="sm" variant="secondary" onClick={addRow} disabled={grid.length >= MAX_ROWS}>
                {s.addRow}
              </Button>
              <Button size="sm" variant="secondary" onClick={removeCol} disabled={width <= 1}>
                {s.removeCol}
              </Button>
              <Button size="sm" variant="secondary" onClick={addCol} disabled={width >= MAX_COLS + 1} title={s.tooWide}>
                {s.addCol}
              </Button>
            </div>
            <p className="mb-3 text-sm text-slate-500">{mode === 'toggle' ? s.modeToggleHint : s.modeLabelsHint}</p>
          </>
        )}

        <div className="flex flex-col items-center gap-3 overflow-x-auto py-2">
          <SeatGrid grid={grid} mode={gridMode} bad={badHere} onCellClick={cycle} onLabelChange={setLabel} />
          <SeatLegend />
        </div>

        {canEdit && (
          <>
            <div className="mt-4 space-y-2">
              {problems.duplicates.length > 0 && <p className="text-sm text-red-700">{s.duplicateLabels(problems.duplicates.join(', '))}</p>}
              {localError && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{localError}</p>}
              {save.error && !fe('name') ? <SetupErrorText error={save.error} /> : null}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
              <Button size="sm" variant="ghost" onClick={renumber}>
                {s.renumber}
              </Button>
              <span className="flex-1" />
              {justSaved && !dirty && <span className="text-sm font-medium text-emerald-700">✓ {s.savedLayout}</span>}
              {dirty && <span className="text-sm text-amber-700">{s.unsavedHint}</span>}
              <Button variant="secondary" onClick={() => navigate(to.setupLayouts())}>
                {c.cancel}
              </Button>
              <Button onClick={onSave} disabled={save.isPending}>
                {save.isPending ? k.saving : s.saveLayout}
              </Button>
            </div>
          </>
        )}
      </SetupSection>

      {confirmApply && (
        <ConfirmDialog
          title={s.applyTemplateTitle}
          body={s.applyTemplateBody}
          confirmLabel={s.applyTemplate}
          onCancel={() => setConfirmApply(false)}
          onConfirm={() => {
            applyTemplate()
            setConfirmApply(false)
          }}
        />
      )}
      {confirmDeck && (
        <ConfirmDialog
          title={s.removeDeckTitle}
          body={s.removeDeckBody}
          danger
          confirmLabel={s.removeDeck}
          onCancel={() => setConfirmDeck(false)}
          onConfirm={removeUpperDeck}
        />
      )}
    </div>
  )
}
