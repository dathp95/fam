/** The vocabulary of every open lesson gathered into one list (the Từ vựng tab). */

import { squash } from './search.ts'
import type { StaticLesson, VocabItem } from './types.ts'

export interface WordEntry {
  /** The word as first written. */
  word: string
  /** Different meanings found for the word, in order of appearance. */
  meanings: string[]
  ipa?: string
  /** One example sentence for each lesson that has one (at most 2 are kept). */
  examples: string[]
  /** The lessons that teach the word, in the order given. */
  lessons: { id: string; title: string }[]
  /** The word and the meanings, prepared for searching (see filterVocab). */
  keys: string[]
}

/** Words that differ only by case or by the spaces around them are one word. */
const keyOf = (word: string): string => word.trim().toLowerCase().replace(/\s+/g, ' ')

/** Gathers the vocabulary of `lessons` into one entry per word, sorted A–Z. Empty words are skipped. */
export function collectVocab(lessons: readonly Pick<StaticLesson, 'id' | 'title' | 'vocab'>[]): WordEntry[] {
  const byWord = new Map<string, WordEntry>()
  for (const l of lessons) {
    for (const item of l.vocab ?? ([] as VocabItem[])) {
      const key = keyOf(item.word)
      if (key === '') continue
      let entry = byWord.get(key)
      if (!entry) {
        entry = { word: item.word.trim(), meanings: [], examples: [], lessons: [], keys: [] }
        byWord.set(key, entry)
      }
      const meaning = item.meaning.trim()
      if (meaning !== '' && !entry.meanings.includes(meaning)) entry.meanings.push(meaning)
      if (!entry.ipa && item.ipa) entry.ipa = item.ipa
      const example = item.example?.trim()
      if (example && entry.examples.length < 2 && !entry.examples.includes(example)) entry.examples.push(example)
      if (!entry.lessons.some((x) => x.id === l.id)) entry.lessons.push({ id: l.id, title: l.title })
    }
  }
  const collator = new Intl.Collator('en', { sensitivity: 'base' }) // one collator: localeCompare would build one per comparison
  const entries = [...byWord.values()].sort((a, b) => collator.compare(a.word, b.word))
  for (const e of entries) e.keys = [squash(e.word), ...e.meanings.map(squash)]
  return entries
}

/** The entries whose word or meaning contains what was typed (accents and case ignored). */
export function filterVocab(entries: readonly WordEntry[], query: string): WordEntry[] {
  if (query.trim() === '') return [...entries]
  const phrase = squash(query)
  if (phrase === '') return [...entries]
  return entries.filter((e) => e.keys.some((k) => k.includes(phrase)))
}
