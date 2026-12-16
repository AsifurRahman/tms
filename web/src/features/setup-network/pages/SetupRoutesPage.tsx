import { common } from '../../../i18n/common'
import { useStrings } from '../../../i18n/strings'
import { SetupPage, SetupSection } from '../../setup-shared'
import { setupNetworkStrings } from '../strings'

/** /setup/routes: routes and stops with travel minutes — placeholder (feature agent replaces the body). Store: src/api/fake/setup. */
export function SetupRoutesPage() {
  const s = useStrings(setupNetworkStrings)
  const c = useStrings(common)
  return (
    <SetupPage title={s.routesTitle} description={s.routesDesc}>
      <SetupSection>
        <p className="text-slate-500">{c.comingSoon}</p>
      </SetupSection>
    </SetupPage>
  )
}
