import { Placeholder } from '../../../components/Placeholder'
import { useStrings } from '../../../i18n/strings'
import { cashStrings } from '../strings'

/** /counter/cash : my cash position, close shift, today's closings. */
export function CashPage() {
  const s = useStrings(cashStrings)
  return <Placeholder title={s.title} feature="cash" />
}
