import { Link } from 'react-router'
import { common } from '../i18n/common'
import { useStrings } from '../i18n/strings'

export function NotFoundPage() {
  const s = useStrings(common)
  return (
    <div className="p-10 text-center">
      <p className="text-lg">{s.notFoundPage}</p>
      <Link to="/" className="mt-3 inline-block text-emerald-700 underline">
        {s.back}
      </Link>
    </div>
  )
}
