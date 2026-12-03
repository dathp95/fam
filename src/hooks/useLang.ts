import { createContext, useContext } from 'react'
import type { UiLang } from '../lib/i18n.ts'
import { MESSAGES, type Messages } from '../lib/messages.ts'

export interface LangValue {
  lang: UiLang
  /** All the texts of the current language. */
  m: Messages
  /** The other language (one tap on the flag). */
  toggle: () => void
}

export const LangContext = createContext<LangValue>({ lang: 'vi', m: MESSAGES.vi, toggle: () => {} })

export const useLang = (): LangValue => useContext(LangContext)
