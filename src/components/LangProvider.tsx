import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { LangContext } from '../hooks/useLang.ts'
import { loadUiLang, otherUiLang, saveUiLang, type UiLang } from '../lib/i18n.ts'
import { MESSAGES } from '../lib/messages.ts'

/** The language of the app's own text: saved choice, else the device language. Also sets <html lang>. */
export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<UiLang>(loadUiLang)
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  const toggle = useCallback(() => {
    setLang((current) => {
      const next = otherUiLang(current)
      saveUiLang(next)
      return next
    })
  }, [])
  const value = useMemo(() => ({ lang, m: MESSAGES[lang], toggle }), [lang, toggle])
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>
}
