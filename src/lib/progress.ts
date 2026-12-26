/** XP, level, streak, passed lessons and listening progress, persisted in localStorage. */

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
  /** Average score of every finished attempt per lesson id (oldest first, last HISTORY_LIMIT kept). */
  history: Record<string, number[]>
  /** Listening: full listens and the place where the learner stopped, per lesson id. */
  listens: Record<string, ListenInfo>
  /** Every day (YYYY-MM-DD, local) with activity, oldest first: the streak calendar. */
  days: string[]
  /** What was practised each day: a sum of SKILL bits (days from before this was recorded have no entry). */
  skills: Record<string, number>
}

/** The three kinds of study a day can hold; `skills[day]` is the sum of the bits. */
export const SKILL = { listen: 1, write: 2, vocab: 4 } as const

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
/** Minimum average score for a lesson to count as passed. */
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
  history: {},
  listens: {},
  days: [],
  skills: {},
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

/** Well-formed day -> skill bits entries only (bits 1-7), the last DAYS_LIMIT days kept. */
function parseSkills(raw: unknown): Record<string, number> {
  if (!isRecord(raw)) return {}
  const days = Object.keys(raw)
    .filter((d) => DAY_RE.test(d))
    .sort()
    .slice(-DAYS_LIMIT)
  const out: Record<string, number> = {}
  for (const d of days) {
    const v = raw[d]
    if (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 7) out[d] = v
  }
  return out
}

/** Days for data saved before the calendar existed: the run of `streak` days that ends on `last`. */
function legacyDays(streak: number, last: string): string[] {
  if (!DAY_RE.test(last) || !(streak > 0)) return []
  const [y, m, d] = last.split('-').map(Number)
  const out: string[] = []
  for (let i = Math.min(Math.floor(streak), 400) - 1; i >= 0; i--) out.push(dayString(new Date(y, m - 1, d - i)))
  return out
}

/**
 * Sanitise any value into a valid Progress: well-formed fields are kept, everything else is dropped
 * or defaulted. Used for localStorage and for imported backups. Never throws.
 */
export function parseProgress(raw: unknown): Progress {
  if (!isRecord(raw)) return emptyProgress()
  return {
    xp: Number(raw.xp) || 0,
    streak: Number(raw.streak) || 0,
    last: typeof raw.last === 'string' ? raw.last : '',
    sentences: Number(raw.sentences) || 0,
    lessonsDone: parseLessonsDone(raw.lessonsDone),
    history: parseHistory(raw.history),
    listens: parseListens(raw.listens),
    days: Array.isArray(raw.days) ? parseDays(raw.days) : legacyDays(Number(raw.streak) || 0, typeof raw.last === 'string' ? raw.last : ''),
    skills: parseSkills(raw.skills),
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

/** Streak and last day after activity at `now` (of kind `skill`): +1 on a new consecutive day, 1 after a gap. */
function touchDay(p: Progress, now: Date, skill: number): Pick<Progress, 'streak' | 'last' | 'days' | 'skills'> {
  const today = dayString(now)
  let streak = p.streak
  if (p.last !== today) {
    const yesterday = dayString(new Date(now.getTime() - 864e5))
    streak = p.last === yesterday ? p.streak + 1 : 1
  }
  const days = p.days.includes(today) ? p.days : [...p.days, today].slice(-DAYS_LIMIT)
  const skills = { ...p.skills, [today]: (p.skills[today] ?? 0) | skill }
  for (const d of Object.keys(skills).sort().slice(0, -DAYS_LIMIT)) delete skills[d]
  return { streak, last: today, days, skills }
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
  return { ...p, ...touchDay(p, now, SKILL.write), xp: p.xp + xp, sentences: p.sentences + 1 }
}

/**
 * A lesson was listened to the end: count it, remember when, forget the resume position, give
 * `xp` (LISTEN_XP, or more for a shadowed lesson) and keep the day streak going. Pure.
 */
export function recordListen(p: Progress, lessonId: string, now = new Date(), xp = LISTEN_XP): Progress {
  const before = Object.hasOwn(p.listens, lessonId) ? p.listens[lessonId].count : 0
  return {
    ...p,
    ...touchDay(p, now, SKILL.listen),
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
  return { ...done, ...touchDay(done, now, SKILL.write), xp: done.xp + xp, sentences: done.sentences + sentenceCount }
}

/** The vocabulary of a lesson was read to the end: counts as studying today (streak, day and the vocabulary skill). Pure. */
export function recordVocab(p: Progress, now = new Date()): Progress {
  return { ...p, ...touchDay(p, now, SKILL.vocab) }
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

/**
 * Forget what is remembered of one lesson (listens and place, attempts, pass), e.g. when the lesson is removed
 * from the catalog: a lesson made again under the same id must start fresh. XP, streak and calendar stay.
 * Same object when nothing is remembered. Pure.
 */
export function forgetLesson(p: Progress, lessonId: string): Progress {
  if (!Object.hasOwn(p.listens, lessonId) && !Object.hasOwn(p.history, lessonId) && !Object.hasOwn(p.lessonsDone, lessonId)) return p
  const { [lessonId]: _l, ...listens } = p.listens
  const { [lessonId]: _h, ...history } = p.history
  const { [lessonId]: _d, ...lessonsDone } = p.lessonsDone
  return { ...p, listens, history, lessonsDone }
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
