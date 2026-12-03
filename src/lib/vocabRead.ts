/** Lessons whose vocabulary the learner has read to the end (the book button turns green). */

const KEY = 'fam.vocab.read'
const MAX = 2000

/** Read the saved ids from untrusted text: unique non-empty strings, at most MAX. Never throws. */
export function parseVocabRead(raw: string | null): Set<string> {
  if (!raw) return new Set()
  try {
    const data: unknown = JSON.parse(raw)
    if (!Array.isArray(data)) return new Set()
    return new Set((data as unknown[]).filter((x): x is string => typeof x === 'string' && x !== '').slice(0, MAX))
  } catch {
    return new Set()
  }
}

export function loadVocabRead(): Set<string> {
  try {
    return parseVocabRead(localStorage.getItem(KEY))
  } catch {
    return new Set()
  }
}

export function saveVocabRead(ids: ReadonlySet<string>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([...ids].slice(-MAX)))
  } catch {
    /* storage unavailable: the book is simply not green next time */
  }
}

/** Remember that the vocabulary of `lessonId` was read to the end; the same set when it already was. Pure. */
export function withVocabRead(ids: ReadonlySet<string>, lessonId: string): ReadonlySet<string> {
  return ids.has(lessonId) ? ids : new Set([...ids, lessonId])
}
