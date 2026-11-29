/**
 * Dictation ("chép chính tả") from the listening list: the XP of a finished lesson and the place where
 * an unfinished one was left, so it can be continued after leaving the screen or the app.
 */

import { LISTEN_XP } from './progress.ts'

/** A finished dictation is worth this many full listens (at an average score of 100). */
export const DICTATION_XP_FACTOR = 5
export const DICTATION_XP = LISTEN_XP * DICTATION_XP_FACTOR

/** XP of a finished dictation: DICTATION_XP scaled by the average score (0-100). */
export function dictationXp(avgScore: number): number {
  if (!Number.isFinite(avgScore)) return 0
  return Math.round((DICTATION_XP * Math.min(100, Math.max(0, avgScore))) / 100)
}

/** An unfinished dictation: the next sentence to type and the scores of those before it. */
export interface DictationState {
  /** Index of the next sentence (0-based). */
  next: number
  /** One score (0-100) per sentence before `next`. */
  scores: number[]
  /** When it was last saved (ms since epoch); the oldest entries are dropped first. */
  at: number
}

export type Dictations = Record<string, DictationState>

const KEY = 'fam.dictate'
/** Unfinished dictations kept at most. */
export const MAX_DICTATIONS = 100
const MAX_SENTENCES = 2000

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Read the saved map from untrusted data: bad entries are dropped. */
export function parseDictations(raw: unknown): Dictations {
  const out: Dictations = {}
  if (!isRecord(raw)) return out
  for (const [id, value] of Object.entries(raw)) {
    if (id === '__proto__' || !isRecord(value)) continue
    const { next, scores, at } = value
    if (typeof next !== 'number' || !Number.isInteger(next) || next < 1 || next > MAX_SENTENCES) continue
    if (!Array.isArray(scores) || scores.length !== next) continue
    if (!scores.every((s) => typeof s === 'number' && Number.isFinite(s) && s >= 0 && s <= 100)) continue
    out[id] = { next, scores: scores as number[], at: typeof at === 'number' && Number.isFinite(at) ? at : 0 }
  }
  return out
}

/** Remember that the learner is about to type sentence `next` (0-based) after `scores`. Pure. */
export function recordDictation(map: Dictations, lessonId: string, scores: number[], now = Date.now()): Dictations {
  if (scores.length === 0) return forgetDictation(map, lessonId)
  const next = { ...map, [lessonId]: { next: scores.length, scores: [...scores], at: now } }
  const ids = Object.keys(next)
  if (ids.length <= MAX_DICTATIONS) return next
  const oldest = ids.sort((a, b) => next[a].at - next[b].at).slice(0, ids.length - MAX_DICTATIONS)
  for (const id of oldest) delete next[id]
  return next
}

/** Forget the saved place of a lesson (finished, or started again). Same object when there is none. Pure. */
export function forgetDictation(map: Dictations, lessonId: string): Dictations {
  if (!Object.hasOwn(map, lessonId)) return map
  const { [lessonId]: _gone, ...rest } = map
  return rest
}

/** Where to continue a lesson of `sentenceCount` sentences, or null to start at the beginning. */
export function resumeDictation(map: Dictations, lessonId: string, sentenceCount: number): DictationState | null {
  const s = Object.hasOwn(map, lessonId) ? map[lessonId] : undefined
  // A lesson edited since (fewer sentences) cannot be continued.
  return s && s.next < sentenceCount ? s : null
}

export function loadDictations(storage: Pick<Storage, 'getItem'> = localStorage): Dictations {
  try {
    const raw = storage.getItem(KEY)
    return raw ? parseDictations(JSON.parse(raw)) : {}
  } catch {
    return {}
  }
}

export function saveDictations(map: Dictations, storage: Pick<Storage, 'setItem' | 'removeItem'> = localStorage): void {
  try {
    if (Object.keys(map).length === 0) storage.removeItem(KEY)
    else storage.setItem(KEY, JSON.stringify(map))
  } catch {
    // Storage full or blocked: the place is simply not remembered.
  }
}
