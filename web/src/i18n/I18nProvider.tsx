import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export type Lang = 'bn' | 'en'

interface I18nState {
  lang: Lang
  setLang: (l: Lang) => void
  toggleLang: () => void
  /** Show numbers with Bangla digits (only applies when lang is bn). */
  bnDigits: boolean
  setBnDigits: (v: boolean) => void
}

const I18nContext = createContext<I18nState | null>(null)

const LANG_KEY = 'tms.lang'
const DIGITS_KEY = 'tms.bnDigits'

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => (localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'bn'))
  const [bnDigits, setBnDigitsState] = useState<boolean>(() => localStorage.getItem(DIGITS_KEY) === '1')

  const setLang = useCallback((l: Lang) => {
    localStorage.setItem(LANG_KEY, l)
    setLangState(l)
  }, [])
  const setBnDigits = useCallback((v: boolean) => {
    localStorage.setItem(DIGITS_KEY, v ? '1' : '0')
    setBnDigitsState(v)
  }, [])

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const value = useMemo<I18nState>(
    () => ({ lang, setLang, toggleLang: () => setLang(lang === 'bn' ? 'en' : 'bn'), bnDigits, setBnDigits }),
    [lang, setLang, bnDigits, setBnDigits],
  )
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nState {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n outside I18nProvider')
  return ctx
}
