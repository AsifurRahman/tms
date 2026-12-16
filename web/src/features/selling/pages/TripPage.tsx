import { Placeholder } from '../../../components/Placeholder'
import { useStrings } from '../../../i18n/strings'
import { sellingStrings } from '../strings'

/** /counter/trips/:tripId?from=&to= : stop pick, seat map, hold, sell. */
export function TripPage() {
  const s = useStrings(sellingStrings)
  return <Placeholder title={s.tripTitle} feature="selling" />
}
