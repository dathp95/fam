import { describe, expect, it } from 'vitest'
import { parseProgress } from './progress.ts'
import { computeStats, recentDays, sampleDays } from './stats.ts'

const NOW = new Date(2026, 11, 7, 12)

describe('computeStats', () => {
  it('is all zero for a new learner', () => {
    const s = computeStats(parseProgress(null), new Set(), NOW)
    expect(s).toMatchObject({ xp: 0, level: 1, streak: 0, activeDays: 0, last7: 0, last30: 0, lessonsHeard: 0, listens: 0, vocabRead: 0, lessonsWritten: 0, attempts: 0, averageBest: 0 })
  })

  it('counts days in the last 7 and 30 days, today included', () => {
    const p = { ...parseProgress(null), days: ['2026-10-01', '2026-11-08', '2026-11-30', '2026-12-01', '2026-12-07'] }
    const s = computeStats(p, new Set(), NOW)
    expect(s.activeDays).toBe(5)
    expect(s.last7).toBe(2) // 12-01 .. 12-07
    expect(s.last30).toBe(4) // 11-08 .. 12-07
  })

  it('adds up listens, vocabulary, dictations and the mean best score', () => {
    const p = {
      ...parseProgress(null),
      xp: 250,
      sentences: 40,
      listens: { a: { count: 3, last: '2026-12-01T00:00:00Z' }, b: { count: 0, last: '', position: 5 }, c: { count: 1, last: '2026-12-02T00:00:00Z' } },
      lessonsDone: { a: { best: 80, at: 1 }, c: { best: 91, at: 2 } },
      history: { a: [50, 80], c: [91] },
    }
    const s = computeStats(p, new Set(['a', 'x']), NOW)
    expect(s).toMatchObject({ xp: 250, level: 3, sentences: 40, lessonsHeard: 2, listens: 4, vocabRead: 2, lessonsWritten: 2, attempts: 3, averageBest: 86 })
  })
})

describe('recentDays', () => {
  it('lists the last days oldest first, today last, and marks the active ones', () => {
    const r = recentDays({ days: ['2026-12-05', '2026-12-07', '2026-01-01'], skills: { '2026-12-07': 7, '2026-12-06': 3, '2026-12-04': 4 } }, 4, NOW)
    expect(r).toEqual([
      { day: '2026-12-04', active: true, skills: 1 },
      { day: '2026-12-05', active: true, skills: null }, // active before skills were recorded
      { day: '2026-12-06', active: true, skills: 2 },
      { day: '2026-12-07', active: true, skills: 3 },
    ])
    expect(recentDays({ days: [], skills: {} }, 1, NOW)).toEqual([{ day: '2026-12-07', active: false, skills: 0 }])
  })
})

describe('sampleDays', () => {
  it('shows every state in turn', () => {
    const r = sampleDays(10)
    expect(r.map((d) => d.skills)).toEqual([0, 1, 2, 3, null, 0, 1, 2, 3, null])
    expect(r.map((d) => d.active)).toEqual([false, true, true, true, true, false, true, true, true, true])
  })
})
