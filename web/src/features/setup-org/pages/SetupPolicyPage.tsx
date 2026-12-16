import { common } from '../../../i18n/common'
import { useStrings } from '../../../i18n/strings'
import { SetupPage, SetupSection } from '../../setup-shared'
import { setupOrgStrings } from '../strings'

/** /setup/policy: cancellation refunds, seat hold, sales close, cash tolerance — placeholder (feature agent replaces the body). Store: src/api/fake/setup. */
export function SetupPolicyPage() {
  const s = useStrings(setupOrgStrings)
  const c = useStrings(common)
  return (
    <SetupPage title={s.policyTitle} description={s.policyDesc}>
      <SetupSection>
        <p className="text-slate-500">{c.comingSoon}</p>
      </SetupSection>
    </SetupPage>
  )
}
