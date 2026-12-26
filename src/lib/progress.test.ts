import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  dayString,
  DAYS_LIMIT,
  effectiveStreak,
  levelOf,
  LISTEN_XP,
  loadProgress,
  PASS_SCORE,
  HISTORY_LIMIT,
  recordAnswer,
  recordAttempt,
  recordLessonDone,
  recordDictationDone,
  recordListen,
  recordVocab,
  SKILL,
  forgetLesson,
  recordPosition,
  resumePosition,
  parseProgress,
  xpIntoLevel,
  type Progress,
} from './progress.ts'
const progress = (over: Partial<Progress> = {}): Progress => ({
  xp: 0,
  streak: 0,
  last: '',
  sentences: 0,
  lessonsDone: {},
  history: {},
  listens: {},
  days: [],
  skills: {},
  ...over,
})

describe('levelOf / xpIntoLevel', () => {
  it('starts at level 1 and rises every 100 XP', () => {
    expect(levelOf(0)).toBe(1)
    expect(levelOf(99)).toBe(1)
    expect(levelOf(100)).toBe(2)
    expect(levelOf(250)).toBe(3)
  })

  it('returns XP inside the current level', () => {
    expect(xpIntoLevel(0)).toBe(0)
    expect(xpIntoLevel(99)).toBe(99)
    expect(xpIntoLevel(100)).toBe(0)
    expect(xpIntoLevel(250)).toBe(50)
  })
})

describe('recordAnswer', () => {
  // Local-time constructors so the date matches toLocaleDateString in any timezone.
  const day = (d: number) => new Date(2026, 5, d, 12, 0, 0)
  const base = progress({ xp: 20, streak: 3, last: '2026-06-10', sentences: 4 })

  it('starts a streak at 1 for a first answer', () => {
    expect(recordAnswer(progress(), 7, day(10))).toEqual(
      progress({ xp: 7, streak: 1, last: '2026-06-10', sentences: 1, days: ['2026-06-10'], skills: { '2026-06-10': 2 } }),
    )
  })

  it('keeps the streak on the same day', () => {
    const p = recordAnswer(base, 10, day(10))
    expect(p.streak).toBe(3)
    expect(p.xp).toBe(30)
    expect(p.sentences).toBe(5)
  })

  it('adds 1 when the last day was yesterday', () => {
    const p = recordAnswer(base, 10, day(11))
    expect(p.streak).toBe(4)
    expect(p.last).toBe('2026-06-11')
  })

  it('resets to 1 after a skipped day', () => {
    expect(recordAnswer(base, 10, day(12)).streak).toBe(1)
  })

  it('does not mutate the input', () => {
    const copy = structuredClone(base)
    recordAnswer(base, 10, day(11))
    expect(base).toEqual(copy)
  })

  it('keeps the completed lessons', () => {
    const p = progress({ lessonsDone: { a: { best: 80, at: 1 } } })
    expect(recordAnswer(p, 5, day(10)).lessonsDone).toEqual(p.lessonsDone)
  })
})

describe('loadProgress', () => {
  const stored = (value: unknown) =>
    vi.stubGlobal('localStorage', {
      getItem: () => (typeof value === 'string' ? value : JSON.stringify(value)),
      setItem: () => {},
    })

  afterEach(() => vi.unstubAllGlobals())

  it('reads data saved before listening existed', () => {
    stored({ xp: 120, streak: 4, last: '2026-06-10', sentences: 30 })
    // no calendar yet: the 4-day run that ends on the last day is rebuilt
    expect(loadProgress()).toEqual(
      progress({ xp: 120, streak: 4, last: '2026-06-10', sentences: 30, days: ['2026-06-07', '2026-06-08', '2026-06-09', '2026-06-10'] }),
    )
  })

  it('tolerates the series-era format (passes counters)', () => {
    stored({ xp: 5, lessonsDone: { 'voa-l01-welcome': { best: 90, at: 1700000000000, passes: 11 } } })
    expect(loadProgress().lessonsDone).toEqual({ 'voa-l01-welcome': { best: 90, at: 1700000000000 } })
  })

  it('drops the picture fields saved by older versions (the picture project was cancelled)', () => {
    stored({
      xp: 9,
      picture: { id: 'met-1', opened: 4, order: [3, 1, 5, 0, 2, 4] },
      picturesDone: ['met-9'],
      album: ['met-9', 'met-8'],
    })
    const p = loadProgress()
    expect(p.xp).toBe(9)
    expect(p).not.toHaveProperty('picture')
    expect(p).not.toHaveProperty('picturesDone')
    expect(p).not.toHaveProperty('album')
  })

  it('drops malformed lessonsDone entries', () => {
    stored({
      lessonsDone: {
        ok: { best: 75, at: 1 },
        noAt: { best: 75 },
        badBest: { best: 'high', at: 1 },
        notObject: 5,
        list: [1, 2],
      },
    })
    expect(loadProgress().lessonsDone).toEqual({ ok: { best: 75, at: 1 } })
    stored({ lessonsDone: 'nope' })
    expect(loadProgress().lessonsDone).toEqual({})
  })

  it('starts fresh for corrupted or missing data', () => {
    stored('{not json')
    expect(loadProgress()).toEqual(progress())
    stored('null')
    expect(loadProgress()).toEqual(progress())
  })
})

describe('recordLessonDone', () => {
  const now = new Date(2026, 5, 10, 12, 0, 0)
  const later = new Date(2026, 5, 11, 12, 0, 0)

  it('has a pass mark of 60', () => {
    expect(PASS_SCORE).toBe(60)
  })

  it('stores the score at exactly 60 and nothing at 59', () => {
    expect(recordLessonDone(progress(), 'l1', 60, now).lessonsDone.l1).toEqual({ best: 60, at: now.getTime() })
    const p = progress()
    expect(recordLessonDone(p, 'l1', 59, now)).toBe(p)
  })

  it('keeps the higher score and its time', () => {
    const first = recordLessonDone(progress(), 'l1', 80, now)
    expect(recordLessonDone(first, 'l1', 65, later)).toBe(first)
    expect(recordLessonDone(first, 'l1', 80, later)).toBe(first)
    expect(recordLessonDone(first, 'l1', 95, later).lessonsDone.l1).toEqual({ best: 95, at: later.getTime() })
  })

  it('handles ids that collide with Object.prototype names', () => {
    const p = recordLessonDone(progress(), 'constructor', 70, now)
    expect(p.lessonsDone.constructor).toEqual({ best: 70, at: now.getTime() })
  })

  it('does not mutate the input', () => {
    const p = progress({ lessonsDone: { a: { best: 70, at: 1 } } })
    const copy = structuredClone(p)
    recordLessonDone(p, 'b', 90, now)
    recordLessonDone(p, 'a', 99, now)
    expect(p).toEqual(copy)
  })
})

describe('attempt history', () => {
  const stored = (value: unknown) =>
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(value), setItem: () => {} })
  afterEach(() => vi.unstubAllGlobals())

  it('appends every attempt, oldest first, pass or fail', () => {
    let p = progress()
    for (const s of [40, 80, 95]) p = recordAttempt(p, 'l1', s)
    p = recordAttempt(p, 'l2', 70)
    expect(p.history).toEqual({ l1: [40, 80, 95], l2: [70] })
  })

  it('keeps only the last 30 attempts', () => {
    let p = progress()
    for (let i = 1; i <= 35; i++) p = recordAttempt(p, 'l1', i)
    expect(p.history.l1).toHaveLength(HISTORY_LIMIT)
    expect(p.history.l1[0]).toBe(6)
    expect(p.history.l1.at(-1)).toBe(35)
  })

  it('does not touch lessonsDone and does not mutate its input', () => {
    const p = progress({ lessonsDone: { l1: { best: 80, at: 1 } }, history: { l1: [80] } })
    const copy = structuredClone(p)
    const next = recordAttempt(p, 'l1', 50)
    expect(next.lessonsDone).toEqual(p.lessonsDone)
    expect(p).toEqual(copy)
  })

  it('ignores non-finite scores and handles ids like "constructor"', () => {
    const p = progress()
    expect(recordAttempt(p, 'l1', Number.NaN)).toBe(p)
    expect(recordAttempt(p, 'constructor', 70).history.constructor).toEqual([70])
  })

  it('loads data saved without history as empty history, without inventing attempts', () => {
    stored({ xp: 5, lessonsDone: { l1: { best: 90, at: 1 } } })
    const loaded = loadProgress()
    expect(loaded.history).toEqual({})
    expect(loaded.lessonsDone.l1.best).toBe(90)
  })

  it('drops invalid history entries and keeps valid ones', () => {
    stored({ history: { ok: [50, 'x', null, 120, -1, Number.NaN, 77], bad: 'nope', empty: [], none: ['a'], __proto__: [1] } })
    expect(loadProgress().history).toEqual({ ok: [50, 77] })
    stored({ history: [1, 2, 3] })
    expect(loadProgress().history).toEqual({})
    stored({ history: 'x' })
    expect(loadProgress().history).toEqual({})
  })

  it('trims a stored list longer than the limit to the last 30', () => {
    stored({ history: { l1: Array.from({ length: 40 }, (_, i) => i + 1) } })
    const h = loadProgress().history.l1
    expect(h).toHaveLength(HISTORY_LIMIT)
    expect(h[0]).toBe(11)
  })

  it('survives a JSON round trip', () => {
    let p = progress()
    for (const s of [40, 80, 95]) p = recordAttempt(p, 'l1', s)
    stored(JSON.parse(JSON.stringify(p)))
    expect(loadProgress().history).toEqual({ l1: [40, 80, 95] })
  })
})

describe('dictation from the listening list', () => {
  const at = (iso: string) => new Date(iso)

  it('recordDictationDone gives the XP, counts the sentences, keeps the attempt and starts the streak', () => {
    const p = recordDictationDone(progress(), 'l1', 80, 80, 12, at('2026-11-20T10:00:00'))
    expect(p.xp).toBe(80)
    expect(p.sentences).toBe(12)
    expect(p.history.l1).toEqual([80])
    expect(p.lessonsDone.l1.best).toBe(80)
    expect(p.streak).toBe(1)
    expect(p.last).toBe('2026-11-20')
  })

  it('a failing average is kept in the history but is not a passed lesson', () => {
    const p = recordDictationDone(progress(), 'l1', 40, 40, 5, at('2026-11-20T10:00:00'))
    expect(p.history.l1).toEqual([40])
    expect(p.lessonsDone).toEqual({})
    expect(p.xp).toBe(40)
  })

  it('does not change the progress it was given', () => {
    const base = progress()
    recordDictationDone(base, 'l1', 90, 90, 3)
    expect(base.xp).toBe(0)
  })
})

describe('listening progress', () => {
  const at = (iso: string) => new Date(iso)

  it('recordListen counts the listen, gives XP and starts the streak', () => {
    const p = recordListen(progress(), 'l1', at('2026-11-20T10:00:00'))
    expect(p.listens.l1).toEqual({ count: 1, last: at('2026-11-20T10:00:00').toISOString() })
    expect(p.xp).toBe(LISTEN_XP)
    expect(p.streak).toBe(1)
    expect(p.last).toBe('2026-11-20')
  })

  it('recordListen can give another amount of XP (a shadowed lesson)', () => {
    const p = recordListen(progress(), 'l1', at('2026-11-20T10:00:00'), LISTEN_XP * 2)
    expect(p.xp).toBe(LISTEN_XP * 2)
    expect(p.listens.l1.count).toBe(1)
  })

  it('a second listen adds 1 to the count, drops the position and keeps the streak on the same day', () => {
    let p = recordPosition(progress(), 'l1', 42, at('2026-11-20T09:00:00'))
    p = recordListen(p, 'l1', at('2026-11-20T10:00:00'))
    p = recordListen(p, 'l1', at('2026-11-20T11:00:00'))
    expect(p.listens.l1.count).toBe(2)
    expect(p.listens.l1.position).toBeUndefined()
    expect(p.streak).toBe(1)
    expect(p.xp).toBe(LISTEN_XP * 2)
  })

  it('listening on consecutive days grows the streak; a gap resets it', () => {
    let p = recordListen(progress(), 'l1', at('2026-11-20T10:00:00'))
    p = recordListen(p, 'l2', at('2026-11-21T10:00:00'))
    expect(p.streak).toBe(2)
    p = recordListen(p, 'l1', at('2026-11-24T10:00:00'))
    expect(p.streak).toBe(1)
  })

  it('forgetLesson drops the place, attempts and pass of one lesson, and keeps XP and the others', () => {
    let p = recordListen(progress(), 'a', at('2026-11-20T09:00:00'), 20)
    p = recordPosition(recordPosition(p, 'a', 42), 'b', 10)
    p = recordLessonDone(recordAttempt(p, 'a', 90), 'a', 90)
    const f = forgetLesson(p, 'a')
    expect(f.listens).not.toHaveProperty('a')
    expect(f.history).not.toHaveProperty('a')
    expect(f.lessonsDone).not.toHaveProperty('a')
    expect(f.listens.b.position).toBe(10)
    expect(f.xp).toBe(p.xp)
    expect(forgetLesson(f, 'a')).toBe(f)
  })

  it('recordPosition stores where to continue without XP or streak, and under 1 s clears it', () => {
    const p = recordPosition(progress(), 'l1', 73.5, at('2026-11-20T10:00:00'))
    expect(p.listens.l1).toMatchObject({ count: 0, position: 73.5 })
    expect(p.xp).toBe(0)
    expect(p.streak).toBe(0)
    expect(resumePosition(p, 'l1')).toBe(73.5)
    expect(recordPosition(p, 'l1', 0.4).listens.l1.position).toBeUndefined()
  })

  it('recordPosition ignores bad values; resumePosition is 0 without a saved place', () => {
    const p = progress()
    expect(recordPosition(p, 'l1', Number.NaN)).toBe(p)
    expect(recordPosition(p, 'l1', -3)).toBe(p)
    expect(resumePosition(p, 'nope')).toBe(0)
    expect(resumePosition(p, '__proto__')).toBe(0)
  })

  it('parseProgress reads listens, drops bad entries and old data has none', () => {
    expect(parseProgress({}).listens).toEqual({})
    const p = parseProgress({
      listens: {
        ok: { count: 2, last: '2026-11-20T10:00:00.000Z', position: 12 },
        noPos: { count: 1, last: 'x', position: -1 },
        badCount: { count: 'a', last: 'x' },
        badLast: { count: 1, last: 5 },
        junk: 7,
      },
    })
    expect(Object.keys(p.listens).sort()).toEqual(['noPos', 'ok'])
    expect(p.listens.ok).toEqual({ count: 2, last: '2026-11-20T10:00:00.000Z', position: 12 })
    expect(p.listens.noPos).toEqual({ count: 1, last: 'x' })
  })
})

describe('streak days', () => {
  const at = (iso: string) => new Date(iso)

  it('listening and answering add today to the calendar once', () => {
    let p = recordListen(progress(), 'l1', at('2026-11-20T10:00:00'))
    p = recordListen(p, 'l2', at('2026-11-20T18:00:00'))
    p = recordAnswer(p, 5, at('2026-11-21T09:00:00'))
    expect(p.days).toEqual(['2026-11-20', '2026-11-21'])
  })

  it('keeps only the last DAYS_LIMIT days', () => {
    const many = Array.from({ length: DAYS_LIMIT }, (_, i) => dayString(new Date(2020, 0, 1 + i)))
    const p = recordListen(progress({ days: many }), 'l1', at('2026-11-20T10:00:00'))
    expect(p.days).toHaveLength(DAYS_LIMIT)
    expect(p.days.at(-1)).toBe('2026-11-20')
    expect(p.days[0]).toBe(many[1])
  })

  it('parseProgress keeps valid unique sorted days and drops the rest', () => {
    const p = parseProgress({ days: ['2026-11-03', '2026-11-01', 'x', 5, '2026-11-03', '2026-1-1'] })
    expect(p.days).toEqual(['2026-11-01', '2026-11-03'])
  })

  it('data saved before the calendar rebuilds the run of days that ends on the last day', () => {
    expect(parseProgress({ streak: 3, last: '2026-11-20' }).days).toEqual(['2026-11-18', '2026-11-19', '2026-11-20'])
    expect(parseProgress({ streak: 0, last: '2026-11-20' }).days).toEqual([])
    expect(parseProgress({ streak: 4, last: 'nope' }).days).toEqual([])
    expect(parseProgress({ streak: 2, last: '2026-03-01' }).days).toEqual(['2026-02-28', '2026-03-01'])
  })

  it('an explicit empty list is respected (no rebuilding)', () => {
    expect(parseProgress({ streak: 3, last: '2026-11-20', days: [] }).days).toEqual([])
  })

  it('effectiveStreak counts only while the last active day is today or yesterday', () => {
    const p = { streak: 5, last: '2026-11-20' }
    expect(effectiveStreak(p, at('2026-11-20T23:00:00'))).toBe(5)
    expect(effectiveStreak(p, at('2026-11-21T08:00:00'))).toBe(5)
    expect(effectiveStreak(p, at('2026-11-22T08:00:00'))).toBe(0)
    expect(effectiveStreak({ streak: 0, last: '' }, at('2026-11-22T08:00:00'))).toBe(0)
  })
})

describe('skills of a day', () => {
  const day = (d: number) => new Date(2026, 5, d, 12, 0, 0)

  it('adds the bit of each kind of study to the day, once each', () => {
    let p = recordListen(progress(), 'a', day(10))
    p = recordListen(p, 'b', day(10))
    expect(p.skills).toEqual({ '2026-06-10': SKILL.listen })
    p = recordAnswer(p, 5, day(10))
    p = recordVocab(p, day(10))
    expect(p.skills).toEqual({ '2026-06-10': SKILL.listen | SKILL.write | SKILL.vocab })
    expect(p.days).toEqual(['2026-06-10'])
  })

  it('vocabulary alone counts as studying: the day and the streak', () => {
    const p = recordVocab(progress(), day(10))
    expect(p).toMatchObject({ streak: 1, last: '2026-06-10', days: ['2026-06-10'], skills: { '2026-06-10': SKILL.vocab } })
  })

  it('reads old data without skills and drops bad entries', () => {
    expect(parseProgress({ xp: 1 }).skills).toEqual({})
    expect(parseProgress({ skills: { '2026-06-10': 3, '2026-06-11': 9, bad: 1, '2026-06-12': 'x' } }).skills).toEqual({ '2026-06-10': 3 })
  })
})
