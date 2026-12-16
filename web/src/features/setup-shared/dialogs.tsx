import { useEffect, type ReactNode } from 'react'
import { common } from '../../i18n/common'
import { useStrings } from '../../i18n/strings'
import { Button } from './fields'

/**
 * Centered modal with title, body and footer. Escape or backdrop click calls onClose.
 * Usage: {open && <Modal title={s.addBus} onClose={close} footer={<>...</>}>form</Modal>}
 */
export function Modal({
  title,
  onClose,
  footer,
  wide = false,
  children,
}: {
  title: ReactNode
  onClose: () => void
  footer?: ReactNode
  wide?: boolean
  children: ReactNode
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="no-print fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[90vh] w-full flex-col rounded-lg bg-white shadow-xl ${wide ? 'max-w-3xl' : 'max-w-lg'}`}
      >
        <h3 className="border-b border-slate-100 px-5 py-3 text-lg font-semibold">{title}</h3>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">{footer}</div>}
      </div>
    </div>
  )
}

/**
 * Yes/no confirmation. `danger` makes the confirm button red. `busy` disables it (pass mutation.isPending).
 * Usage: {confirmDelete && <ConfirmDialog title=.. body=.. danger onConfirm={() => del.mutate(id)} onCancel={() => set(null)} />}
 */
export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  title: ReactNode
  body?: ReactNode
  confirmLabel?: string
  danger?: boolean
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const c = useStrings(common)
  return (
    <Modal
      title={title}
      onClose={onCancel}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel}>
            {c.cancel}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} disabled={busy} onClick={onConfirm} autoFocus>
            {confirmLabel ?? c.confirm}
          </Button>
        </>
      }
    >
      {body && <div className="text-slate-700">{body}</div>}
    </Modal>
  )
}
