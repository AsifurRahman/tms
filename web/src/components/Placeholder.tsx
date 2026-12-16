import { useParams } from 'react-router'
import { common } from '../i18n/common'
import { useStrings } from '../i18n/strings'

/** Temporary page body for feature routes not built yet. Feature agents replace their usage. */
export function Placeholder({ title, feature }: { title: string; feature: string }) {
  const s = useStrings(common)
  const params = useParams()
  return (
    <div className="mx-auto max-w-3xl p-8">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-2 text-slate-500">{s.comingSoon}</p>
      <p className="mt-4 font-mono text-xs text-slate-400">
        feature: {feature} {Object.keys(params).length > 0 && `params: ${JSON.stringify(params)}`}
      </p>
    </div>
  )
}
