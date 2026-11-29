/** XP, level, streak, passed lessons and the picture being uncovered, persisted in localStorage. */

import {
  isPermutation,
  PICTURE_TILES,
  randomIndex,
  revealedTiles,
  shuffle,
  TILES_PER_PASS,
  type Random,
} from './pictures.ts'
import type { Picture, PictureProgress } from './types.ts'

export interface LessonDone {
  /** Best average score (0-100) among passing attempts. */
  best: number
  /** Timestamp (ms) of the attempt that set `best`. */
  at: number
}

export interface Progress {
  xp: number
  streak: number
  /** Last practice day, YYYY-MM-DD (local time). */
  last: string
  sentences: number
  /** Lessons passed (average ≥ PASS_SCORE), keyed by lesson id. */
  lessonsDone: Record<string, LessonDone>
  /** The picture being uncovered, or null before the first one is picked. */
  picture: PictureProgress | null
  /** Pictures completed in the current cycle (oldest first). Reset when a new cycle starts. */
  picturesDone: string[]
  /** Every picture ever completed (oldest first), never reset: the album. */
  album: string[]
  /** Average score of every finished attempt per lesson id (oldest first, last HISTORY_LIMIT kept). */
  history: Record<string, number[]>
  /** Listening: full listens and the place where the learner stopped, per lesson id. */
  listens: Record<string, ListenInfo>
  /** Every day (YYYY-MM-DD, local) with activity, oldest first: the streak calendar. */
  days: string[]
}

export interface ListenInfo {
  /** Times the lesson was listened to the end. */
  count: number
  /** When it was last listened to (ISO timestamp); the "Gần đây" tab sorts by this. */
  last: string
  /** Where the learner stopped (seconds), to continue from; absent once a listen is finished. */
  position?: number
}

const KEY = 'fam.prog'
export const XP_PER_LEVEL = 100
/** Minimum average score for a lesson to count as passed (opens a picture tile). */
export const PASS_SCORE = 60
/** How many finished attempts are remembered per lesson. */
export const HISTORY_LIMIT = 30
/** XP for one full listen of a lesson (replays included). */
export const LISTEN_XP = 20
/** How many active days are remembered. */
export const DAYS_LIMIT = 800

const emptyProgress = (): Progress => ({
  xp: 0,
  streak: 0,
  last: '',
  sentences: 0,
  lessonsDone: {},
  picture: null,
  picturesDone: [],
  album: [],
  history: {},
  listens: {},
  days: [],
})

/** Local calendar day as YYYY-MM-DD. */
export const dayString = (d: Date): string => d.toLocaleDateString('en-CA')

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** Keep only well-formed entries. Extra fields from older versions (e.g. `passes`) are dropped. */
function parseLessonsDone(raw: unknown): Record<string, LessonDone> {
  const out: Record<string, LessonDone> = {}
  if (!isRecord(raw)) return out
  for (const [id, v] of Object.entries(raw)) {
    if (id === '__proto__') continue
    if (isRecord(v) && finite(v.best) && finite(v.at)) out[id] = { best: v.best, at: v.at }
  }
  return out
}

/** Well-formed attempt lists only: scores 0-100, the last HISTORY_LIMIT kept, bad entries dropped. */
function parseHistory(raw: unknown): Record<string, number[]> {
  const out: Record<string, number[]> = {}
  if (!isRecord(raw)) return out
  for (const [id, v] of Object.entries(raw)) {
    if (id === '__proto__' || !Array.isArray(v)) continue
    const scores = (v as unknown[]).filter((x): x is number => finite(x) && x >= 0 && x <= 100)
    if (scores.length > 0) out[id] = scores.slice(-HISTORY_LIMIT)
  }
  return out
}

/** Well-formed listen entries only; `position` is kept when it is a non-negative number. */
function parseListens(raw: unknown): Record<string, ListenInfo> {
  const out: Record<string, ListenInfo> = {}
  if (!isRecord(raw)) return out
  for (const [id, v] of Object.entries(raw)) {
    if (id === '__proto__' || !isRecord(v)) continue
    if (!finite(v.count) || v.count < 0 || typeof v.last !== 'string') continue
    out[id] = { count: Math.floor(v.count), last: v.last, ...(finite(v.position) && v.position >= 0 && { position: v.position }) }
  }
  return out
}

/** Valid, unique days in order; anything else is dropped, the last DAYS_LIMIT are kept. */
function parseDays(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const days = new Set<string>()
  for (const v of raw as unknown[]) if (typeof v === 'string' && DAY_RE.test(v)) days.add(v)
  return [...days].sort().slice(-DAYS_LIMIT)
}

/** Days for data saved before the calendar existed: the run of `streak` days that ends on `last`. */
function legacyDays(streak: number, last: string): string[] {
  if (!DAY_RE.test(last) || !(streak > 0)) return []
  const [y, m, d] = last.split('-').map(Number)
  const out: string[] = []
  for (let i = Math.min(Math.floor(streak), 400) - 1; i >= 0; i--) out.push(dayString(new Date(y, m - 1, d - i)))
  return out
}

/** A valid picture state, or null (also for anything saved by older versions). */
function parsePictureProgress(raw: unknown): PictureProgress | null {
  if (!isRecord(raw)) return null
  const { id, opened, order } = raw
  if (typeof id !== 'string' || !id) return null
  if (typeof opened !== 'number' || !Number.isInteger(opened) || opened < 0 || opened > PICTURE_TILES) return null
  if (!isPermutation(order, PICTURE_TILES)) return null
  return { id, opened, order: [...order] }
}

/** Unique, non-empty ids in their original order. */
function parseIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const out: string[] = []
  for (const v of raw as unknown[]) {
    if (typeof v === 'string' && v && !out.includes(v)) out.push(v)
  }
  return out
}

/** Album for data saved before it existed: the pictures done in the cycle, plus a finished current one. */
function legacyAlbum(picturesDone: string[], picture: PictureProgress | null): string[] {
  const ids = [...picturesDone]
  if (picture && picture.opened >= PICTURE_TILES && !ids.includes(picture.id)) ids.push(picture.id)
  return ids
}

/**
 * Sanitise any value into a valid Progress: well-formed fields are kept, everything else is dropped
 * or defaulted. Used for localStorage and for imported backups. Never throws.
 */
export function parseProgress(raw: unknown): Progress {
  if (!isRecord(raw)) return emptyProgress()
  const picture = parsePictureProgress(raw.picture)
  const picturesDone = parseIds(raw.picturesDone)
  return {
    xp: Number(raw.xp) || 0,
    streak: Number(raw.streak) || 0,
    last: typeof raw.last === 'string' ? raw.last : '',
    sentences: Number(raw.sentences) || 0,
    lessonsDone: parseLessonsDone(raw.lessonsDone),
    picture,
    picturesDone,
    // Saved before the album existed: start it from what is known to be completed.
    album: Array.isArray(raw.album) ? parseIds(raw.album) : legacyAlbum(picturesDone, picture),
    history: parseHistory(raw.history),
    listens: parseListens(raw.listens),
    days: Array.isArray(raw.days) ? parseDays(raw.days) : legacyDays(Number(raw.streak) || 0, typeof raw.last === 'string' ? raw.last : ''),
  }
}

export function loadProgress(): Progress {
  try {
    return parseProgress(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    return emptyProgress() // corrupted or unavailable storage: start fresh
  }
}

export function saveProgress(p: Progress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p))
  } catch {
    /* storage may be full or disabled */
  }
}

export const levelOf = (xp: number) => Math.floor(xp / XP_PER_LEVEL) + 1
export const xpIntoLevel = (xp: number) => xp % XP_PER_LEVEL

/** Streak and last day after activity at `now`: +1 on a new consecutive day, 1 after a gap. */
function touchDay(p: Progress, now: Date): Pick<Progress, 'streak' | 'last' | 'days'> {
  const today = dayString(now)
  let streak = p.streak
  if (p.last !== today) {
    const yesterday = dayString(new Date(now.getTime() - 864e5))
    streak = p.last === yesterday ? p.streak + 1 : 1
  }
  const days = p.days.includes(today) ? p.days : [...p.days, today].slice(-DAYS_LIMIT)
  return { streak, last: today, days }
}

/**
 * The streak as it stands today: the stored value while the last active day is today or yesterday,
 * otherwise 0 (it only restarts at 1 with the next activity).
 */
export function effectiveStreak(p: Pick<Progress, 'streak' | 'last'>, now: Date = new Date()): number {
  const today = dayString(now)
  const yesterday = dayString(new Date(now.getTime() - 864e5))
  return p.last === today || p.last === yesterday ? p.streak : 0
}

/** Returns the updated progress after answering one sentence. Pure. */
export function recordAnswer(p: Progress, xp: number, now = new Date()): Progress {
  return { ...p, ...touchDay(p, now), xp: p.xp + xp, sentences: p.sentences + 1 }
}

/**
 * A lesson was listened to the end: count it, remember when, forget the resume position, give
 * `xp` (LISTEN_XP, or more for a shadowed lesson) and keep the day streak going. Pure.
 */
export function recordListen(p: Progress, lessonId: string, now = new Date(), xp = LISTEN_XP): Progress {
  const before = Object.hasOwn(p.listens, lessonId) ? p.listens[lessonId].count : 0
  return {
    ...p,
    ...touchDay(p, now),
    xp: p.xp + xp,
    listens: { ...p.listens, [lessonId]: { count: before + 1, last: now.toISOString() } },
  }
}

/**
 * A dictation was finished: record its average score like any attempt, give `xp` (decided by the
 * caller), count its sentences and keep the day streak going. Pure.
 */
export function recordDictationDone(p: Progress, lessonId: string, avgScore: number, xp: number, sentenceCount: number, now = new Date()): Progress {
  const done = recordLessonDone(recordAttempt(p, lessonId, avgScore), lessonId, avgScore, now)
  return { ...done, ...touchDay(done, now), xp: done.xp + xp, sentences: done.sentences + sentenceCount }
}

/**
 * Remember where the learner stopped (seconds) so the lesson can be continued. Under 1 s clears it.
 * Does not count as a listen (no XP, no streak) but makes the lesson "recent". Non-finite or negative
 * values are ignored (same object returned). Pure.
 */
export function recordPosition(p: Progress, lessonId: string, seconds: number, now = new Date()): Progress {
  if (!finite(seconds) || seconds < 0) return p
  const before = Object.hasOwn(p.listens, lessonId) ? p.listens[lessonId] : undefined
  const info: ListenInfo = { count: before?.count ?? 0, last: now.toISOString(), ...(seconds >= 1 && { position: seconds }) }
  return { ...p, listens: { ...p.listens, [lessonId]: info } }
}

/** Where to continue a lesson from (seconds), or 0 to start at the beginning. */
export function resumePosition(p: Progress, lessonId: string): number {
  return (Object.hasOwn(p.listens, lessonId) ? p.listens[lessonId].position : undefined) ?? 0
}

/**
 * Append the average score of one finished attempt (pass or fail, replays included) to the lesson's
 * history, keeping the last HISTORY_LIMIT. Non-finite scores are ignored (same object returned). Pure.
 */
export function recordAttempt(p: Progress, lessonId: string, avgScore: number): Progress {
  if (!finite(avgScore)) return p
  const before = Object.hasOwn(p.history, lessonId) ? p.history[lessonId] : []
  const scores = [...before, avgScore].slice(-HISTORY_LIMIT)
  return { ...p, history: { ...p.history, [lessonId]: scores } }
}

/**
 * Remember the best passing score of a lesson (shown as "Đã qua · 90"). Below PASS_SCORE, or not
 * better than the stored score, the same object is returned. Pure.
 */
export function recordLessonDone(p: Progress, lessonId: string, avgScore: number, now = new Date()): Progress {
  if (avgScore < PASS_SCORE) return p
  const previous = Object.hasOwn(p.lessonsDone, lessonId) ? p.lessonsDone[lessonId] : undefined
  if (previous && avgScore <= previous.best) return p
  return { ...p, lessonsDone: { ...p.lessonsDone, [lessonId]: { best: avgScore, at: now.getTime() } } }
}

/**
 * Pick a random picture that is not in `picturesDone`. When every picture is done, a new cycle
 * starts: choose among the others than the one completed last (`picturesDone` becomes just that
 * one), or the same picture again when there is only one. Returns null without pictures. Pure.
 */
export function pickNextPicture(
  pictures: Picture[],
  picturesDone: string[],
  random: Random = Math.random,
): { picture: Picture; picturesDone: string[] } | null {
  if (pictures.length === 0) return null
  let candidates = pictures.filter((p) => !picturesDone.includes(p.id))
  let done = picturesDone
  if (candidates.length === 0) {
    const last = picturesDone.at(-1)
    const others = pictures.filter((p) => p.id !== last)
    if (others.length > 0) {
      candidates = others
      done = last !== undefined && pictures.some((p) => p.id === last) ? [last] : []
    } else {
      candidates = pictures
      done = []
    }
  }
  return { picture: candidates[randomIndex(candidates.length, random)], picturesDone: done }
}

const startPicture = (picture: Picture, random: Random): PictureProgress => ({
  id: picture.id,
  opened: 0,
  order: shuffle(PICTURE_TILES, random),
})

/**
 * Make sure there is a picture to show: keeps the current one (even when complete) if it is still
 * in the catalog, otherwise picks a new covered picture. No pictures: unchanged. Pure.
 */
export function ensureActivePicture(p: Progress, pictures: Picture[], random: Random = Math.random): Progress {
  if (p.picture && pictures.some((x) => x.id === p.picture?.id)) return p
  const next = pickNextPicture(pictures, p.picturesDone, random)
  if (!next) return p
  return { ...p, picture: startPicture(next.picture, random), picturesDone: next.picturesDone }
}

/**
 * Call when a new lesson attempt starts. A completed picture stays on Home until then (description,
 * bonus lesson); from here on the learner works on a NEW, still covered picture, so the Practice
 * screen never shows the finished one. Any other state (no picture, picture still being opened,
 * picture no longer in the catalog) is returned unchanged. Pure.
 */
export function advancePicture(p: Progress, pictures: Picture[], random: Random = Math.random): Progress {
  const current = p.picture
  if (!current || current.opened < PICTURE_TILES || !pictures.some((x) => x.id === current.id)) return p
  const next = pickNextPicture(pictures, p.picturesDone, random)
  if (!next) return p
  return { ...p, picture: startPicture(next.picture, random), picturesDone: next.picturesDone }
}

/** What the result screen should say about the picture after finishing a lesson. */
export type PictureOutcome =
  | {
      kind: 'opened'
      picture: Picture
      /** All open tiles after this pass. */
      revealed: number[]
      /** The tiles this pass just opened (one in real mode, several in test mode). */
      fresh: number[]
      /** How many tiles are open now. */
      count: number
      complete: boolean
      /** A new picture was started by this pass (the previous one was already complete). */
      started: boolean
    }
  | { kind: 'failed' } // average below PASS_SCORE

/**
 * Apply one finished lesson to the picture: every pass (average ≥ PASS_SCORE, replays included)
 * opens the next `tilesPerPass` tiles (never more than the picture has). Opening the 6th tile
 * completes the picture and adds it to `picturesDone` and to the album. A pass after a completed picture starts a
 * new random one first. Nothing happens below PASS_SCORE.
 * Without pictures the outcome is null. Pure.
 */
export function recordPicturePass(
  p: Progress,
  pictures: Picture[],
  avgScore: number,
  random: Random = Math.random,
  tilesPerPass: number = TILES_PER_PASS,
): { progress: Progress; outcome: PictureOutcome | null } {
  if (pictures.length === 0) return { progress: p, outcome: null }
  if (avgScore < PASS_SCORE) return { progress: p, outcome: { kind: 'failed' } }

  let state: PictureProgress | null = null
  if (p.picture && p.picture.opened < PICTURE_TILES && pictures.some((x) => x.id === p.picture?.id)) {
    state = p.picture
  }
  let done = p.picturesDone
  const started = state === null && p.picture !== null
  if (!state) {
    const next = pickNextPicture(pictures, done, random)
    if (!next) return { progress: p, outcome: null }
    state = startPicture(next.picture, random)
    done = next.picturesDone
  }

  const opened = Math.min(PICTURE_TILES, state.opened + Math.max(1, Math.floor(tilesPerPass)))
  const picture: PictureProgress = { ...state, opened }
  let album = p.album
  if (opened === PICTURE_TILES) {
    if (!done.includes(picture.id)) done = [...done, picture.id]
    if (!album.includes(picture.id)) album = [...album, picture.id]
  }
  const shown = pictures.find((x) => x.id === picture.id)
  if (!shown) return { progress: p, outcome: null }
  return {
    progress: { ...p, picture, picturesDone: done, album },
    outcome: {
      kind: 'opened',
      picture: shown,
      revealed: revealedTiles(picture),
      fresh: picture.order.slice(state.opened, opened),
      count: opened,
      complete: opened === PICTURE_TILES,
      started,
    },
  }
}

/** The pictures of the album that are still in the catalog, oldest first. */
export function albumPictures(p: Pick<Progress, 'album'>, pictures: Picture[]): Picture[] {
  return p.album.flatMap((id) => pictures.find((x) => x.id === id) ?? [])
}
