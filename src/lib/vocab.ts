/** Vocabulary of a lesson: a short list to look through before listening ("từ vựng"). */

import type { VocabItem } from './types.ts'

export const MAX_VOCAB = 300
export const MAX_WORD = 80
export const MAX_MEANING = 200

const clean = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim().replace(/\s+/g, ' ') : null)

/** Validate the optional `vocab` array of a lesson in the catalog: `[{word, meaning}]`. */
export function parseVocab(raw: unknown): { ok: true; value: VocabItem[] } | { ok: false; error: string } {
  if (!Array.isArray(raw)) return { ok: false, error: 'vocab phải là một danh sách.' }
  if (raw.length > MAX_VOCAB) return { ok: false, error: `vocab tối đa ${MAX_VOCAB} từ.` }
  const out: VocabItem[] = []
  for (let i = 0; i < raw.length; i++) {
    const item: unknown = raw[i]
    const rec = typeof item === 'object' && item !== null && !Array.isArray(item) ? (item as Record<string, unknown>) : {}
    const word = clean(rec.word)
    const meaning = clean(rec.meaning)
    if (!word || word.length > MAX_WORD) return { ok: false, error: `từ vựng ${i + 1} cần "word" (tối đa ${MAX_WORD} ký tự).` }
    if (!meaning || meaning.length > MAX_MEANING) return { ok: false, error: `từ vựng ${i + 1} cần "meaning" (tối đa ${MAX_MEANING} ký tự).` }
    out.push({ word, meaning })
  }
  return { ok: true, value: out }
}

/** Separators between the word and its meaning on one line, tried in this order. */
const SEPARATORS = ['\t', ' | ', ' - ', ' – ', ' — ', ' = '] as const

/**
 * The admin's text: one word per line as `word - nghĩa` (a tab, `|`, `=` or an en/em dash also work, so a
 * copy from a spreadsheet is fine). Blank lines are skipped. An empty text is an empty list.
 */
export function parseVocabText(text: string): { ok: true; value: VocabItem[] } | { ok: false; error: string } {
  const items: unknown[] = []
  const lines = text.split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line) continue
    const sep = SEPARATORS.map((s) => ({ s, at: line.indexOf(s) })).filter((x) => x.at > 0).sort((a, b) => a.at - b.at)[0]
    if (!sep) return { ok: false, error: `Dòng ${i + 1} cần dạng "từ - nghĩa".` }
    items.push({ word: line.slice(0, sep.at), meaning: line.slice(sep.at + sep.s.length) })
  }
  const parsed = parseVocab(items)
  return parsed.ok ? parsed : { ok: false, error: `Từ vựng: ${parsed.error}` }
}

/** The text form of a list (what the admin edits). */
export const formatVocab = (items: readonly VocabItem[]): string => items.map((v) => `${v.word} - ${v.meaning}`).join('\n')
