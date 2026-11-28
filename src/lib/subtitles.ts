/**
 * Translated subtitles. Each sentence may carry `subs`: language code -> text ({vi: "...", zh: "..."}).
 * Which languages exist is decided by the data; SUB_LANGUAGES only gives them a name and lists the
 * languages an admin can add from the review screen. Pure helpers, no React.
 */

import type { TimedSentence } from './types.ts'

export interface SubLanguage {
  /** Code stored in the lesson JSON (BCP 47 style, lower case). */
  id: string
  /** Name of the language, in the language itself (admin lists, screen readers). */
  label: string
  /** Two-letter tag shown on the learner's subtitle button. */
  short: string
}

/** Languages offered for editing. To add one, append it here: nothing else needs to change. */
export const SUB_LANGUAGES: readonly SubLanguage[] = [
  { id: 'vi', label: 'Tiếng Việt', short: 'VN' },
  { id: 'zh', label: '中文', short: 'CH' },
  { id: 'fr', label: 'Français', short: 'FR' },
  { id: 'ja', label: '日本語', short: 'JP' },
  { id: 'ko', label: '한국어', short: 'KR' },
  { id: 'es', label: 'Español', short: 'ES' },
  { id: 'de', label: 'Deutsch', short: 'DE' },
]

/** Language codes as stored in the data: "vi", "zh", "pt-br". */
const CODE = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/

/** Name of a language; an unknown code is shown in upper case ("XX"). */
export function subLabel(id: string): string {
  return SUB_LANGUAGES.find((l) => l.id === id)?.label ?? id.toUpperCase()
}

/** The tag on the subtitle button: "VN", "CH"…; an unknown code is shown in upper case. */
export const subShort = (id: string): string => SUB_LANGUAGES.find((l) => l.id === id)?.short ?? id.toUpperCase()

const nonBlank = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''

/**
 * Read the subtitles of one sentence from JSON: `subs` (code -> text) plus the older `vi` string,
 * which counts as `subs.vi` unless `subs.vi` exists. Bad codes and blank or non-text values are
 * dropped. Returns undefined when nothing is left.
 */
export function parseSubs(subs: unknown, legacyVi?: unknown): Record<string, string> | undefined {
  const out: Record<string, string> = {}
  if (typeof subs === 'object' && subs !== null && !Array.isArray(subs)) {
    for (const [code, text] of Object.entries(subs)) {
      if (CODE.test(code) && nonBlank(text)) out[code] = text.trim()
    }
  }
  if (out.vi === undefined && nonBlank(legacyVi)) out.vi = legacyVi.trim()
  return Object.keys(out).length > 0 ? out : undefined
}

/** Languages that have a subtitle in at least one sentence: known ones in SUB_LANGUAGES order, then the rest A-Z. */
export function availableSubLangs(sentences: readonly Pick<TimedSentence, 'subs'>[]): string[] {
  const found = new Set<string>()
  for (const s of sentences) for (const code of Object.keys(s.subs ?? {})) found.add(code)
  const known = SUB_LANGUAGES.map((l) => l.id).filter((id) => found.has(id))
  const rest = [...found].filter((id) => !known.includes(id)).sort()
  return [...known, ...rest]
}

/** The subtitle of a sentence in `lang`, or undefined. */
export const subText = (s: Pick<TimedSentence, 'subs'>, lang: string | null): string | undefined =>
  lang === null ? undefined : s.subs?.[lang]

/** A copy of the sentence with its `lang` subtitle set; blank text removes it (and `subs` when it becomes empty). */
export function withSub<S extends Pick<TimedSentence, 'subs'>>(s: S, lang: string, text: string): S {
  const subs = { ...s.subs }
  if (text.trim() === '') delete subs[lang]
  else subs[lang] = text
  const { subs: _old, ...rest } = s
  return (Object.keys(subs).length > 0 ? { ...rest, subs } : rest) as S
}

/** Subtitles of two sentences joined (used when sentences are merged): same language, texts joined by a space. */
export function mergeSubs(
  a: Record<string, string> | undefined,
  b: Record<string, string> | undefined,
): Record<string, string> | undefined {
  const out: Record<string, string> = {}
  for (const code of new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])) {
    out[code] = `${a?.[code]?.trim() ?? ''} ${b?.[code]?.trim() ?? ''}`.trim()
  }
  return parseSubs(out)
}

export type ApplyLinesResult =
  | { ok: true; sentences: TimedSentence[] }
  | { ok: false; lines: number; expected: number }

/**
 * Fill the `lang` subtitle of every sentence from pasted text: one line per sentence, in order. Empty
 * lines are ignored. Applies only when the number of lines equals the number of sentences, so a
 * missing line can never shift all the others.
 */
export function applySubtitleLines(sentences: readonly TimedSentence[], lang: string, pasted: string): ApplyLinesResult {
  const lines = pasted
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== '')
  if (lines.length !== sentences.length) return { ok: false, lines: lines.length, expected: sentences.length }
  return { ok: true, sentences: sentences.map((s, i) => withSub(s, lang, lines[i])) }
}

/** How many sentences have a subtitle in `lang`. */
export const countSubs = (sentences: readonly Pick<TimedSentence, 'subs'>[], lang: string): number =>
  sentences.filter((s) => nonBlank(s.subs?.[lang])).length
