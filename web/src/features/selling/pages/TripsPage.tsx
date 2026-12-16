import { Placeholder } from '../../../components/Placeholder'
import { useStrings } from '../../../i18n/strings'
import { sellingStrings } from '../strings'

/** /counter: today's trips. */
export function TripsPage() {
  const s = useStrings(sellingStrings)
  return <Placeholder title={s.tripsTitle} feature="selling" />
}
