import { common } from '../../../i18n/common'
import { useStrings } from '../../../i18n/strings'
import { SetupPage, SetupSection } from '../../setup-shared'
import { setupNetworkStrings } from '../strings'

/** /setup/fares: fare matrix per route and coach type — placeholder (feature agent replaces the body). Store: src/api/fake/setup. */
export function SetupFaresPage() {
  const s = useStrings(setupNetworkStrings)
  const c = useStrings(common)
  return (
    <SetupPage title={s.faresTitle} description={s.faresDesc}>
      <SetupSection>
        <p className="text-slate-500">{c.comingSoon}</p>
      </SetupSection>
    </SetupPage>
  )
}
