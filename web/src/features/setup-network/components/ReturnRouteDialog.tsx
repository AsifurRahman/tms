import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { createReturnRoute, listFares, setupQk, type SetupRoute } from '../../../api/fake/setup'
import { common } from '../../../i18n/common'
import { useI18n } from '../../../i18n/I18nProvider'
import { useStrings } from '../../../i18n/strings'
import { Button, Modal, SetupErrorText, useSetupMutation } from '../../setup-shared'
import { networkExtraStrings } from '../extraStrings'
import { routeName, stopName } from '../util'

/** "Create return route" (decision 9): preview of the reversed route, optional mirrored fares. Opens the new route afterwards. */
export function ReturnRouteDialog({
  route,
  isJustCreated,
  onClose,
  onCreated,
}: {
  route: SetupRoute
  isJustCreated: boolean
  onClose: () => void
  onCreated: (created: SetupRoute) => void
}) {
  const x = useStrings(networkExtraStrings)
  const c = useStrings(common)
  const { lang } = useI18n()
  const fares = useQuery({ queryKey: setupQk.fares(route.id), queryFn: () => listFares(route.id) })
  const [copyFares, setCopyFares] = useState(true)
  const mut = useSetupMutation(() => createReturnRoute(route.id, { copyFares: copyFares && (fares.data?.length ?? 0) > 0 }))

  const rev = [...route.stops].reverse()
  const hasFares = (fares.data?.length ?? 0) > 0

  return (
    <Modal
      title={x.returnTitle}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {isJustCreated ? x.returnLater : c.cancel}
          </Button>
          <Button disabled={mut.isPending} onClick={() => mut.mutate(undefined, { onSuccess: onCreated })}>
            {x.returnCreate}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        {isJustCreated && <p className="rounded bg-emerald-50 px-3 py-2 text-emerald-800">✓ {x.savedNewRoute}</p>}
        <p className="text-slate-600">{x.returnBody}</p>
        <p>
          <span className="text-slate-500">{x.returnStops}:</span>{' '}
          {rev.map((st) => stopName(st, lang)).join(' → ')}
        </p>
        <p className="text-slate-500">
          {x.returnName}: <span className="text-slate-800">{routeName({ name: reverseLabel(route.name, route), nameBn: reverseLabel(route.nameBn, route, true) }, lang)}</span>
        </p>
        {hasFares ? (
          <label className="flex items-center gap-2 text-slate-700">
            <input type="checkbox" checked={copyFares} onChange={(e) => setCopyFares(e.target.checked)} className="h-4 w-4 accent-emerald-700" />
            {x.returnCopyFares}
          </label>
        ) : (
          fares.data && <p className="text-xs text-slate-500">{x.returnNoFares}</p>
        )}
        <SetupErrorText error={mut.error} />
      </div>
    </Modal>
  )
}

/** Preview of the reversed name (same rule as the store). */
function reverseLabel(name: string, route: SetupRoute, bn = false): string {
  const parts = name.split(/\s+-\s+/)
  const first = route.stops[0]
  const last = route.stops[route.stops.length - 1]
  return parts.length > 1 ? [...parts].reverse().join(' - ') : `${bn ? last.nameBn : last.name} - ${bn ? first.nameBn : first.name}`
}
