import { common } from '../../../i18n/common'
import { useStrings } from '../../../i18n/strings'
import { SetupPage, SetupSection } from '../../setup-shared'
import { setupFleetStrings } from '../strings'

/** /setup/layouts: seat layout designer and templates — placeholder (feature agent replaces the body). Store: src/api/fake/setup. */
export function SetupLayoutsPage() {
  const s = useStrings(setupFleetStrings)
  const c = useStrings(common)
  return (
    <SetupPage title={s.layoutsTitle} description={s.layoutsDesc}>
      <SetupSection>
        <p className="text-slate-500">{c.comingSoon}</p>
      </SetupSection>
    </SetupPage>
  )
}
