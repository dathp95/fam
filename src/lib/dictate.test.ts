import { describe, expect, it } from 'vitest'
import {
  DICTATION_XP,
  dictationXp,
  forgetDictation,
  loadDictations,
  MAX_DICTATIONS,
  parseDictations,
  recordDictation,
  resumeDictation,
  saveDictations,
} from './dictate.ts'
import { LISTEN_XP } from './progress.ts'

describe('dictationXp', () => {
  it('a perfect dictation is worth five full listens', () => {
    expect(DICTATION_XP).toBe(LISTEN_XP * 5)
    expect(dictationXp(100)).toBe(100)
  })
  it('scales with the average score and stays inside 0..DICTATION_XP', () => {
    expect(dictationXp(0)).toBe(0)
    expect(dictationXp(50)).toBe(50)
    expect(dictationXp(87)).toBe(87)
    expect(dictationXp(150)).toBe(100)
    expect(dictationXp(-5)).toBe(0)
    expect(dictationXp(Number.NaN)).toBe(0)
  })
})

describe('recordDictation / resumeDictation / forgetDictation', () => {
  it('remembers the next sentence and the scores before it', () => {
    const m = recordDictation({}, 'a', [100, 80, 0], 5)
    expect(m.a).toEqual({ next: 3, scores: [100, 80, 0], at: 5 })
    expect(resumeDictation(m, 'a', 10)).toEqual(m.a)
  })
  it('does not change the map it was given, and copies the scores', () => {
    const base = {}
    const scores = [90]
    const m = recordDictation(base, 'a', scores)
    scores.push(10)
    expect(base).toEqual({})
    expect(m.a.scores).toEqual([90])
  })
  it('no scores means nothing to continue', () => {
    expect(recordDictation({}, 'a', [])).toEqual({})
    const m = recordDictation({}, 'a', [70])
    expect(recordDictation(m, 'a', [])).toEqual({})
  })
  it('cannot continue a lesson that now has fewer sentences', () => {
    const m = recordDictation({}, 'a', [1, 2, 3])
    expect(resumeDictation(m, 'a', 3)).toBeNull() // next (3) is past the last sentence
    expect(resumeDictation(m, 'a', 4)).not.toBeNull()
    expect(resumeDictation(m, 'other', 10)).toBeNull()
  })
  it('forget removes one lesson and returns the same object when there is none', () => {
    const m = recordDictation(recordDictation({}, 'a', [50]), 'b', [60])
    expect(Object.keys(forgetDictation(m, 'a'))).toEqual(['b'])
    expect(forgetDictation(m, 'zzz')).toBe(m)
  })
  it('keeps at most MAX_DICTATIONS, dropping the oldest', () => {
    let m = {}
    for (let i = 0; i <= MAX_DICTATIONS; i++) m = recordDictation(m, `l${i}`, [50], i)
    expect(Object.keys(m)).toHaveLength(MAX_DICTATIONS)
    expect(m).not.toHaveProperty('l0')
    expect(m).toHaveProperty(`l${MAX_DICTATIONS}`)
  })
})

describe('parseDictations', () => {
  it('reads good entries and drops bad ones', () => {
    const out = parseDictations({
      ok: { next: 2, scores: [100, 40], at: 7 },
      wrongLength: { next: 3, scores: [100], at: 1 },
      badScore: { next: 1, scores: [101], at: 1 },
      zero: { next: 0, scores: [], at: 1 },
      notNumber: { next: 1, scores: ['x'], at: 1 },
      junk: 5,
    })
    expect(Object.keys(out)).toEqual(['ok'])
  })
  it('survives non-objects and a missing timestamp', () => {
    expect(parseDictations(null)).toEqual({})
    expect(parseDictations([1, 2])).toEqual({})
    expect(parseDictations({ a: { next: 1, scores: [5] } }).a.at).toBe(0)
  })
  it('ignores __proto__', () => {
    const raw = JSON.parse('{"__proto__": {"next": 1, "scores": [5], "at": 1}}')
    expect(Object.keys(parseDictations(raw))).toEqual([])
  })
})

describe('load / save', () => {
  const fake = () => {
    const data = new Map<string, string>()
    return {
      data,
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    }
  }
  it('round-trips, and removes the key when there is nothing left', () => {
    const s = fake()
    saveDictations(recordDictation({}, 'a', [90, 70], 3), s)
    expect(loadDictations(s).a).toEqual({ next: 2, scores: [90, 70], at: 3 })
    saveDictations({}, s)
    expect(s.data.size).toBe(0)
  })
  it('a broken or missing value is an empty map', () => {
    const s = fake()
    expect(loadDictations(s)).toEqual({})
    s.data.set('fam.dictate', '{oops')
    expect(loadDictations(s)).toEqual({})
  })
  it('a storage that throws does not break the app', () => {
    const boom = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('full')
      },
      removeItem: () => {
        throw new Error('blocked')
      },
    }
    expect(loadDictations(boom)).toEqual({})
    expect(() => saveDictations({ a: { next: 1, scores: [1], at: 0 } }, boom)).not.toThrow()
  })
})
