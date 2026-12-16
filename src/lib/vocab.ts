/** Vocabulary of a lesson: a short list to look through before listening ("từ vựng"). */

import type { VocabItem } from './types.ts'

export const MAX_VOCAB = 300
export const MAX_WORD = 80
export const MAX_MEANING = 200
export const MAX_IPA = 60
export const MAX_EXAMPLE = 300

const clean = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim().replace(/\s+/g, ' ') : null)

/** Validate the optional `vocab` array of a lesson in the catalog: `[{word, meaning, ipa?, example?}]`. */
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
    const ipa = rec.ipa === undefined ? null : clean(rec.ipa)
    if (rec.ipa !== undefined && (!ipa || ipa.length > MAX_IPA)) return { ok: false, error: `từ vựng ${i + 1}: "ipa" tối đa ${MAX_IPA} ký tự.` }
    const example = rec.example === undefined ? null : clean(rec.example)
    if (rec.example !== undefined && (!example || example.length > MAX_EXAMPLE)) {
      return { ok: false, error: `từ vựng ${i + 1}: "example" tối đa ${MAX_EXAMPLE} ký tự.` }
    }
    if (rec.star !== undefined && typeof rec.star !== 'boolean') return { ok: false, error: `từ vựng ${i + 1}: "star" phải là true hoặc false.` }
    out.push({ word, meaning, ...(ipa && { ipa }), ...(example && { example }), ...(rec.star === true && { star: true }) })
  }
  return { ok: true, value: out }
}

/** Separators between the word and its meaning on a line without tabs, tried in this order. */
const SEPARATORS = [' | ', ' - ', ' – ', ' — ', ' = '] as const

/** A pronunciation such as /ruː'tiːn/ (also with brackets around it). */
const IPA = /^[/[].+[/\]]$/

/** Fields of a spreadsheet-like line: word [ipa] meaning [example], cells apart by a tab (or 2+ spaces). */
function fromColumns(cells: string[]): unknown {
  const { word: first, star } = takeStar(cells[0])
  let word = first
  let ipa: string | undefined
  // The pronunciation may sit at the end of the first cell ("routine /ruː'tiːn/") or in a cell of its own.
  const inline = /^(.*\S)\s+([/[][^/\]]+[/\]])$/.exec(word)
  if (inline) {
    word = inline[1]
    ipa = inline[2]
  }
  const rest: string[] = []
  for (const cell of cells.slice(1)) {
    if (ipa === undefined && IPA.test(cell)) ipa = cell
    else rest.push(cell)
  }
  return { word, ...(ipa && { ipa }), meaning: rest[0], ...(rest[1] && { example: rest.slice(1).join(' ') }), ...(star && { star }) }
}

/** A single leading "*" marks a favourite word (`**bold**` from a pasted table does not). */
function takeStar(text: string): { word: string; star: boolean } {
  const m = /^\*(?!\*)\s*(.+)$/.exec(text.trim())
  return m ? { word: m[1], star: true } : { word: text, star: false }
}

/**
 * The admin's text: one word per line. Either `word - nghĩa` (also `|`, `=`, en/em dash), or columns
 * pasted from a spreadsheet, apart by a tab: `word  [/ipa/]  nghĩa  [câu ví dụ]`. Blank lines are skipped.
 * An empty text is an empty list.
 */
export function parseVocabText(text: string): { ok: true; value: VocabItem[] } | { ok: false; error: string } {
  const items: unknown[] = []
  const lines = text.split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line) continue
    const cells = line
      .split(/\t| {2,}/)
      .map((c) => c.trim())
      .filter(Boolean)
    if (cells.length >= 2) {
      items.push(fromColumns(cells))
      continue
    }
    const sep = SEPARATORS.map((s) => ({ s, at: line.indexOf(s) }))
      .filter((x) => x.at > 0)
      .sort((a, b) => a.at - b.at)[0]
    if (!sep) return { ok: false, error: `Dòng ${i + 1} cần dạng "từ - nghĩa".` }
    const { word, star } = takeStar(line.slice(0, sep.at))
    items.push({ word, meaning: line.slice(sep.at + sep.s.length), ...(star && { star }) })
  }
  const parsed = parseVocab(items)
  return parsed.ok ? parsed : { ok: false, error: `Từ vựng: ${parsed.error}` }
}

/** The text form of a list (what the admin edits): `word - nghĩa`, or tab columns when there is a pronunciation or example. */
export const formatVocab = (items: readonly VocabItem[]): string =>
  items
    .map((v) => {
      const word = v.star ? `* ${v.word}` : v.word
      return v.ipa || v.example ? [word, v.ipa ?? '', v.meaning, v.example ?? ''].join('\t').replace(/\t+$/, '') : `${word} - ${v.meaning}`
    })
    .join('\n')
