import { Placeholder } from '../../../components/Placeholder'
import { useStrings } from '../../../i18n/strings'
import { dashboardStrings } from '../strings'

/** /dashboard : owner/manager dashboard (phone-first, polls every 5s). */
export function DashboardPage() {
  const s = useStrings(dashboardStrings)
  return <Placeholder title={s.title} feature="dashboard" />
}
