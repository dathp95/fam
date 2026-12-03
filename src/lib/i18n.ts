/** Language of the app's own text (menus, buttons, hints). Not the language of the lessons or their subtitles. */

export type UiLang = 'vi' | 'en'
export const UI_LANGS: readonly UiLang[] = ['vi', 'en']
export const UI_LANG_KEY = 'fam.ui.lang'

/** A saved value read as a language, or null for anything else. */
export const parseUiLang = (raw: unknown): UiLang | null => (raw === 'vi' || raw === 'en' ? raw : null)

/** The device language ("en", "en-GB"…) decides the first visit: English devices get English, everything else Vietnamese. */
export const detectUiLang = (deviceLanguage: string | undefined | null): UiLang =>
  /^en(?:$|[-_])/i.test(deviceLanguage ?? '') ? 'en' : 'vi'

/** The saved choice, else the device language. Never throws. */
export function loadUiLang(): UiLang {
  try {
    const saved = parseUiLang(localStorage.getItem(UI_LANG_KEY))
    if (saved) return saved
  } catch {
    /* storage unavailable: fall through to the device language */
  }
  return detectUiLang(typeof navigator === 'undefined' ? null : navigator.language)
}

export function saveUiLang(lang: UiLang): void {
  try {
    localStorage.setItem(UI_LANG_KEY, lang)
  } catch {
    /* storage unavailable: the choice is lost on reload */
  }
}

/** One tap on the flag: the other language. */
export const otherUiLang = (lang: UiLang): UiLang => (lang === 'vi' ? 'en' : 'vi')
