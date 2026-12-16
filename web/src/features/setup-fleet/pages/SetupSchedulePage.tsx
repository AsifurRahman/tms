import { common } from '../../../i18n/common'
import { useStrings } from '../../../i18n/strings'
import { SetupPage, SetupSection } from '../../setup-shared'
import { setupFleetStrings } from '../strings'

/** /setup/schedule: recurring trip schedule + generated trips preview — placeholder (feature agent replaces the body). Store: src/api/fake/setup. */
export function SetupSchedulePage() {
  const s = useStrings(setupFleetStrings)
  const c = useStrings(common)
  return (
    <SetupPage title={s.scheduleTitle} description={s.scheduleDesc}>
      <SetupSection>
        <p className="text-slate-500">{c.comingSoon}</p>
      </SetupSection>
    </SetupPage>
  )
}
