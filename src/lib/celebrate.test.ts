import { describe, expect, it } from 'vitest'
import { buildCelebration, congratsTitle } from './celebrate.ts'
import { recordListen, type Progress } from './progress.ts'

const base = (over: Partial<Progress> = {}): Progress => ({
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
  ...over,
})

const at = (iso: string) => new Date(iso)

describe('congratsTitle', () => {
  it('names the level on a level up', () => {
    expect(congratsTitle(3, 4, 0)).toBe('Lên cấp 4!')
  })
  it('has wording for the first listen and for every fifth', () => {
    expect(congratsTitle(1, null, 0.9)).toBe('Bài đầu tiên, chúc mừng bạn!')
    expect(congratsTitle(5, null, 0.9)).toBe('5 lần rồi, kiên trì quá!')
    expect(congratsTitle(10, null, 0.9)).toBe('10 lần rồi, kiên trì quá!')
  })
  it('otherwise picks one of the cheers, whatever the random value', () => {
    const titles = new Set([0, 0.25, 0.5, 0.75, 0.999, 1, 5, -1].map((p) => congratsTitle(2, null, p)))
    expect(titles.size).toBeGreaterThan(1)
    for (const t of titles) expect(t).toBeTruthy()
  })
})

describe('buildCelebration', () => {
  it('reports the XP, streak and the bar movement of a listen', () => {
    const before = base({ xp: 20, streak: 1, last: '2026-11-27', days: ['2026-11-27'] })
    const after = recordListen(before, 'l1', at('2026-11-28T10:00:00'))
    const c = buildCelebration(before, after, 'l1', 7, 0, at('2026-11-28T10:00:00'))
    expect(c).toMatchObject({ id: 7, xp: 20, levelUp: null, streak: 2, newDay: true, count: 1, fromPct: 20, toPct: 40 })
    expect(c.title).toBe('Bài đầu tiên, chúc mừng bạn!')
  })

  it('is not a new day for a second listen the same day', () => {
    const first = recordListen(base(), 'l1', at('2026-11-28T09:00:00'))
    const second = recordListen(first, 'l1', at('2026-11-28T10:00:00'))
    const c = buildCelebration(first, second, 'l1', 1, 0, at('2026-11-28T10:00:00'))
    expect(c).toMatchObject({ newDay: false, count: 2, streak: 1 })
  })

  it('detects a level up and fills the bar to the end', () => {
    const before = base({ xp: 90, streak: 3, last: '2026-11-28', days: ['2026-11-28'] })
    const after = recordListen(before, 'l1', at('2026-11-28T10:00:00'))
    const c = buildCelebration(before, after, 'l1', 1, 0, at('2026-11-28T10:00:00'))
    expect(c).toMatchObject({ levelUp: 2, fromPct: 90, toPct: 100, title: 'Lên cấp 2!' })
  })

  it('counts the listens of that lesson only', () => {
    let p = base()
    for (let i = 0; i < 4; i++) p = recordListen(p, 'other', at('2026-11-28T09:00:00'))
    const after = recordListen(p, 'l1', at('2026-11-28T10:00:00'))
    expect(buildCelebration(p, after, 'l1', 1, 0, at('2026-11-28T10:00:00')).count).toBe(1)
  })
})
