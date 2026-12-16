import { common } from '../../../i18n/common'
import { useStrings } from '../../../i18n/strings'
import { SetupPage, SetupSection } from '../../setup-shared'
import { setupFleetStrings } from '../strings'

/** /setup/buses: buses (registration, coach type, seat layout) — placeholder (feature agent replaces the body). Store: src/api/fake/setup. */
export function SetupBusesPage() {
  const s = useStrings(setupFleetStrings)
  const c = useStrings(common)
  return (
    <SetupPage title={s.busesTitle} description={s.busesDesc}>
      <SetupSection>
        <p className="text-slate-500">{c.comingSoon}</p>
      </SetupSection>
    </SetupPage>
  )
}
