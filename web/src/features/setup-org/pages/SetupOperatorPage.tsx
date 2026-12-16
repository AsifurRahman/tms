import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { getOperator, setupQk, updateOperator, type OperatorProfile } from '../../../api/fake/setup'
import { common } from '../../../i18n/common'
import { useI18n } from '../../../i18n/I18nProvider'
import { useStrings } from '../../../i18n/strings'
import {
  Button,
  FormGrid,
  SetupErrorText,
  SetupPage,
  SetupSection,
  TextAreaField,
  TextField,
  setupSharedStrings,
  useCanEditSetup,
  useFieldError,
  useSetupErrorMessage,
  useSetupMutation,
} from '../../setup-shared'
import { setupOrgStrings } from '../strings'

/** /setup/operator: operator profile with a live 80mm ticket header/footer preview. */
export function SetupOperatorPage() {
  const s = useStrings(setupOrgStrings)
  const c = useStrings(common)
  const err = useSetupErrorMessage()
  const q = useQuery({ queryKey: setupQk.operator(), queryFn: getOperator })
  return (
    <SetupPage title={s.operatorTitle} description={s.operatorDesc}>
      {q.isError && <p className="text-red-700">{s.loadError}: {err(q.error)}</p>}
      {q.isLoading && <p className="text-slate-500">{c.loading}</p>}
      {q.data && <OperatorForm initial={q.data} />}
    </SetupPage>
  )
}

function OperatorForm({ initial }: { initial: OperatorProfile }) {
  const s = useStrings(setupOrgStrings)
  const k = useStrings(setupSharedStrings)
  const canEdit = useCanEditSetup()
  const [v, setV] = useState<OperatorProfile>(initial)
  const [savedAt, setSavedAt] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const save = useSetupMutation((p: OperatorProfile) => updateOperator(p))
  const fe = useFieldError(save.error)
  const set = <K extends keyof OperatorProfile>(key: K, val: OperatorProfile[K]) => {
    setSavedAt(false)
    setV((p) => ({ ...p, [key]: val }))
  }
  const prefix = v.ticketPrefix.toUpperCase()
  const prefixChanged = prefix !== initial.ticketPrefix

  const pickLogo = (file: File | undefined) => {
    if (!file) return
    const r = new FileReader()
    r.onload = () => set('logoDataUrl', String(r.result))
    r.readAsDataURL(file)
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <fieldset disabled={!canEdit} className="min-w-0 space-y-4 border-0 p-0">
        <SetupSection title={s.secIdentity}>
          <FormGrid cols={2}>
            <TextField label={s.nameBn} required value={v.nameBn} onChange={(x) => set('nameBn', x)} error={fe('name')} />
            <TextField label={s.nameEn} required value={v.name} onChange={(x) => set('name', x)} />
            <TextField
              label={s.prefix}
              required
              value={v.ticketPrefix}
              maxLength={4}
              onChange={(x) => set('ticketPrefix', x.toUpperCase().replace(/[^A-Z]/g, ''))}
              hint={s.prefixHint}
              error={fe('ticketPrefix')}
            />
            <TextField label={s.phone} type="tel" value={v.phone} maxLength={11} onChange={(x) => set('phone', x)} error={fe('phone')} />
            <TextAreaField label={s.addressBn} rows={2} value={v.addressBn} onChange={(x) => set('addressBn', x)} />
            <TextAreaField label={s.addressEn} rows={2} value={v.address} onChange={(x) => set('address', x)} />
          </FormGrid>
          {prefixChanged && (
            <p className="mt-3 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">{s.prefixWarn}</p>
          )}
        </SetupSection>

        <SetupSection title={s.secBranding}>
          <div className="mb-4 flex items-center gap-4">
            <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded border border-dashed border-slate-300 bg-slate-50 text-center text-xs text-slate-400">
              {v.logoDataUrl ? <img src={v.logoDataUrl} alt="" className="h-full w-full object-contain" /> : s.logoPlaceholder}
            </div>
            <div className="flex gap-2">
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => pickLogo(e.target.files?.[0])} />
              <Button variant="secondary" onClick={() => fileRef.current?.click()}>
                {s.logoUpload}
              </Button>
              {v.logoDataUrl && (
                <Button variant="ghost" onClick={() => set('logoDataUrl', null)}>
                  {s.logoRemove}
                </Button>
              )}
            </div>
          </div>
          <FormGrid cols={2}>
            <TextAreaField label={s.footerBn} rows={3} value={v.ticketFooterBn} onChange={(x) => set('ticketFooterBn', x)} />
            <TextAreaField label={s.footerEn} rows={3} value={v.ticketFooter} onChange={(x) => set('ticketFooter', x)} />
            <TextField
              label={s.smsSender}
              value={v.smsSenderName}
              maxLength={11}
              onChange={(x) => set('smsSenderName', x.toUpperCase())}
              hint={s.smsSenderHint}
              error={fe('smsSenderName')}
            />
          </FormGrid>
        </SetupSection>

        <SetupErrorText error={save.error && !['name', 'ticketPrefix', 'phone', 'smsSenderName'].includes((save.error as { field?: string }).field ?? '') ? save.error : null} />
        {canEdit && <div className="flex items-center gap-3">
          <Button
            disabled={save.isPending}
            onClick={() => save.mutate(v, { onSuccess: (p) => { setV(p); setSavedAt(true) } })}
          >
            {save.isPending ? k.saving : s.saveProfile}
          </Button>
          {savedAt && <span className="text-sm text-emerald-700">{k.saved}</span>}
        </div>}
      </fieldset>

      <aside className="lg:sticky lg:top-4 lg:self-start">
        <SetupSection title={s.preview}>
          <TicketPreview v={v} prefix={prefix} />
          <p className="mt-2 text-xs text-slate-500">{s.previewHint}</p>
        </SetupSection>
      </aside>
    </div>
  )
}

function TicketPreview({ v, prefix }: { v: OperatorProfile; prefix: string }) {
  const s = useStrings(setupOrgStrings)
  const { lang } = useI18n()
  const name = lang === 'bn' ? v.nameBn : v.name
  const addr = lang === 'bn' ? v.addressBn : v.address
  const footer = lang === 'bn' ? v.ticketFooterBn : v.ticketFooter
  return (
    <div className="mx-auto w-[280px] rounded-sm border border-slate-300 bg-white px-3 py-3 font-mono text-[12px] leading-snug shadow-inner">
      <div className="text-center">
        {v.logoDataUrl && <img src={v.logoDataUrl} alt="" className="mx-auto mb-1 h-10 object-contain" />}
        <div className="text-sm font-bold">{name || '—'}</div>
        {addr && <div>{addr}</div>}
        {v.phone && <div>{v.phone}</div>}
      </div>
      <div className="my-2 border-t border-dashed border-slate-400" />
      <div className="font-bold">
        {prefix || '??'}-000123
      </div>
      <div>{s.sampleRoute}</div>
      <div>{s.sampleDate}</div>
      <div>{s.sampleSeat}</div>
      <div>{s.sampleFare}</div>
      <div className="my-2 border-t border-dashed border-slate-400" />
      <div className="whitespace-pre-line text-center">{footer || '—'}</div>
    </div>
  )
}
