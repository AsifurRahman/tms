import { useState } from 'react'
import { createStop, type SetupStop } from '../../../api/fake/setup'
import { useI18n } from '../../../i18n/I18nProvider'
import { useStrings } from '../../../i18n/strings'
import { Button, Modal, SetupErrorText, TextField, useFieldError, useSetupMutation } from '../../setup-shared'
import { networkExtraStrings } from '../extraStrings'

/**
 * A searchable stop chooser: the button shows the chosen stop; clicking opens a dialog with a search box over the
 * shared stop list and an inline "add new stop". `onPick` gets the chosen (or just created) stop.
 */
export function StopPicker({
  value,
  stops,
  takenIds,
  invalid,
  disabled,
  onPick,
}: {
  value: SetupStop | undefined
  /** the shared list (active stops are pickable) */
  stops: SetupStop[]
  /** stops already on this route (shown as taken) */
  takenIds: Set<string>
  invalid?: boolean
  disabled?: boolean
  onPick: (stop: SetupStop) => void
}) {
  const x = useStrings(networkExtraStrings)
  const { lang } = useI18n()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)

  const query = q.trim().toLowerCase()
  const list = stops.filter((st) => st.active || st.id === value?.id).filter((st) => !query || st.name.toLowerCase().includes(query) || st.nameBn.includes(q.trim()))

  const close = () => {
    setOpen(false)
    setAdding(false)
    setQ('')
  }
  const pick = (st: SetupStop) => {
    onPick(st)
    close()
  }

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className={`flex w-full items-center justify-between gap-2 rounded border bg-white px-2 py-1.5 text-left hover:border-emerald-600 disabled:bg-slate-100 disabled:hover:border-slate-300 ${
          invalid ? 'border-red-400' : 'border-slate-300'
        }`}
      >
        {value ? (
          <span>
            <span className="font-medium">{lang === 'bn' ? value.nameBn : value.name}</span>{' '}
            <span className="text-xs text-slate-500">{lang === 'bn' ? value.name : value.nameBn}</span>
            {!value.active && <span className="ml-1 text-xs text-slate-400">{x.inactiveStop}</span>}
          </span>
        ) : (
          <span className="text-slate-400">{x.pickStop}</span>
        )}
        <span className="text-slate-400" aria-hidden>
          ▾
        </span>
      </button>

      {open && !adding && (
        <Modal title={x.pickStopTitle} onClose={close}>
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={x.searchStop}
            className="w-full rounded border border-slate-300 px-3 py-2 focus:border-emerald-600 focus:outline-none"
          />
          <ul className="mt-2 max-h-64 divide-y divide-slate-100 overflow-y-auto rounded border border-slate-200">
            {list.length === 0 && <li className="px-3 py-3 text-sm text-slate-500">{x.noStopMatch}</li>}
            {list.map((st) => {
              const taken = takenIds.has(st.id) && st.id !== value?.id
              return (
                <li key={st.id}>
                  <button
                    type="button"
                    disabled={taken}
                    onClick={() => pick(st)}
                    className={`flex w-full items-center justify-between px-3 py-2 text-left hover:bg-emerald-50 disabled:text-slate-400 disabled:hover:bg-transparent ${
                      st.id === value?.id ? 'bg-emerald-50 font-medium' : ''
                    }`}
                  >
                    <span>
                      {lang === 'bn' ? st.nameBn : st.name} <span className="text-xs text-slate-500">{lang === 'bn' ? st.name : st.nameBn}</span>
                    </span>
                    {taken && <span className="text-xs">{x.alreadyInRoute}</span>}
                    {!st.active && <span className="text-xs">{x.inactiveStop}</span>}
                  </button>
                </li>
              )
            })}
          </ul>
          <Button variant="ghost" className="mt-3" onClick={() => setAdding(true)}>
            {x.addNewStop(q.trim())}
          </Button>
        </Modal>
      )}
      {open && adding && <AddStopModal initialName={q.trim()} onClose={() => setAdding(false)} onCreated={pick} />}
    </>
  )
}

/** Inline "add new stop" (name in both languages) that selects the new stop right away. */
function AddStopModal({ initialName, onClose, onCreated }: { initialName: string; onClose: () => void; onCreated: (s: SetupStop) => void }) {
  const x = useStrings(networkExtraStrings)
  const isBn = /[\u0980-\u09FF]/.test(initialName)
  const [name, setName] = useState(isBn ? '' : initialName)
  const [nameBn, setNameBn] = useState(isBn ? initialName : '')
  const [submitted, setSubmitted] = useState(false)
  const mut = useSetupMutation(createStop)
  const fe = useFieldError(mut.error)
  const submit = () => {
    setSubmitted(true)
    if (!name.trim() || !nameBn.trim()) return
    mut.mutate({ name, nameBn, active: true }, { onSuccess: onCreated })
  }
  return (
    <Modal
      title={x.addNewStopTitle}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            ←
          </Button>
          <Button disabled={mut.isPending} onClick={submit}>
            {x.addAndPick}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <TextField label={x.stopNameBn} required value={nameBn} error={submitted && !nameBn.trim() ? x.errStopNames : fe('nameBn')} onChange={setNameBn} />
        <TextField label={x.stopNameEn} required value={name} error={submitted && !name.trim() ? x.errStopNames : fe('name')} onChange={setName} />
        <SetupErrorText error={mut.error && !fe('name') && !fe('nameBn') ? mut.error : null} />
      </div>
    </Modal>
  )
}
