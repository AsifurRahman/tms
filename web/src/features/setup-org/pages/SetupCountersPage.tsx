import { common } from '../../../i18n/common'
import { useStrings } from '../../../i18n/strings'
import { SetupPage, SetupSection } from '../../setup-shared'
import { setupOrgStrings } from '../strings'

/** /setup/counters: counters — placeholder (feature agent replaces the body). Store: src/api/fake/setup. */
export function SetupCountersPage() {
  const s = useStrings(setupOrgStrings)
  const c = useStrings(common)
  return (
    <SetupPage title={s.countersTitle} description={s.countersDesc}>
      <SetupSection>
        <p className="text-slate-500">{c.comingSoon}</p>
      </SetupSection>
    </SetupPage>
  )
}
