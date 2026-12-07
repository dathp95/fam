import { describe, expect, it } from 'vitest'
import { currentLesson, defaultTab, HOME_TABS, LISTEN_TABS, nextSort, orderedLessons, sortByLessonOrder, stepTab, tabsFor, unfinishedLessons } from './homeTabs.ts'
import type { Level, StaticLesson } from './types.ts'

const l = (id: string, level: Level, order?: number): StaticLesson => ({
  id,
  kind: 'static',
  title: id,
  langId: 'en',
  createdAt: 0,
  audioUrl: `lessons/${id}.mp3`,
  duration: 5,
  sentences: [{ id: `${id}-1`, text: 'Hi.', start: 0, end: 2 }],
  level,
  source: { name: 'n', url: 'https://example.com', license: 'l' },
  ...(order !== undefined && { order }),
})

describe('HOME_TABS', () => {
  it('has Đang học and Bài tập in that order', () => {
    expect(HOME_TABS.map((t) => t.label)).toEqual(['Đang học', 'Bài tập'])
    expect(HOME_TABS.map((t) => t.id)).toEqual(['learning', 'lessons'])
  })
})

describe('orderedLessons / currentLesson', () => {
  const lessons = [l('b2', 'A2', 1), l('a2', 'A1', 2), l('a1', 'A1', 1)]

  it('orders by level and order', () => {
    expect(orderedLessons(lessons).map((x) => x.id)).toEqual(['a1', 'a2', 'b2'])
  })

  it('is the first lesson that is not done yet', () => {
    expect(currentLesson(lessons, () => false)?.id).toBe('a1')
    expect(currentLesson(lessons, (id) => id === 'a1')?.id).toBe('a2')
    expect(currentLesson(lessons, (id) => id === 'a1' || id === 'a2')?.id).toBe('b2')
  })

  it('skips ahead of a gap: only the first undone lesson counts', () => {
    expect(currentLesson(lessons, (id) => id === 'a2')?.id).toBe('a1')
  })

  it('is the last lesson when everything is done', () => {
    expect(currentLesson(lessons, () => true)?.id).toBe('b2')
  })

  it('is undefined without lessons', () => {
    expect(currentLesson([], () => false)).toBeUndefined()
  })
})

describe('stepTab', () => {
  it('moves right and left and wraps around', () => {
    expect(stepTab('learning', 1)).toBe('lessons')
    expect(stepTab('lessons', 1)).toBe('learning')
    expect(stepTab('learning', -1)).toBe('lessons')
    expect(stepTab('lessons', -1)).toBe('learning')
  })
})

describe('listening tabs', () => {
  it('are Thư mục, Nghe and Gần đây, opening on Nghe', () => {
    expect(LISTEN_TABS.map((t) => t.label)).toEqual(['Gần đây', 'Thư mục', 'Nghe', 'Từ vựng', 'Thành tích'])
    expect(tabsFor(false)).toBe(LISTEN_TABS)
    expect(tabsFor(true)).toBe(HOME_TABS)
    expect(defaultTab(false)).toBe('listen')
    expect(defaultTab(true)).toBe('learning')
  })

  it('stepTab wraps inside the given tabs', () => {
    expect(stepTab('recent', 1, LISTEN_TABS)).toBe('menu')
    expect(stepTab('menu', 1, LISTEN_TABS)).toBe('listen')
    expect(stepTab('listen', 1, LISTEN_TABS)).toBe('words')
    expect(stepTab('words', 1, LISTEN_TABS)).toBe('achievements')
    expect(stepTab('achievements', 1, LISTEN_TABS)).toBe('recent')
    expect(stepTab('recent', -1, LISTEN_TABS)).toBe('achievements')
    expect(stepTab('menu', -1, LISTEN_TABS)).toBe('recent')
  })
})

describe('unfinishedLessons', () => {
  const lessons = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id, sentences: [1, 2, 3] }))
  const at = (iso: string) => Date.parse(iso)
  const now = at('2026-11-26T09:00:00.000Z')
  const listens = {
    a: { count: 1, last: '2026-11-25T10:00:00.000Z' }, // finished: not listed
    b: { count: 0, last: '2026-11-25T10:00:00.000Z', position: 30 }, // stopped part-way, yesterday
    c: { count: 3, last: '2026-11-24T10:00:00.000Z', position: 5 }, // 47 hours ago: still shown
    f: { count: 0, last: '2026-11-24T08:00:00.000Z', position: 5 }, // 49 hours ago: gone
    gone: { count: 0, last: '2026-11-25T11:00:00.000Z', position: 9 },
  }
  const dictations = {
    d: { next: 1, scores: [80], at: at('2026-11-25T20:00:00.000Z') },
    e: { next: 3, scores: [80, 90, 70], at: at('2026-11-25T21:00:00.000Z') }, // all sentences done: not unfinished
  }

  it('lists listens and dictations stopped part-way, most recent first, skipping finished and unknown ids', () => {
    expect(unfinishedLessons(lessons, listens, dictations, now).map((l) => l.id)).toEqual(['d', 'b', 'c'])
  })

  it('drops a listen or a dictation not touched for more than two days, each kind on its own', () => {
    expect(unfinishedLessons(lessons, listens, dictations, now).map((l) => l.id)).not.toContain('f')
    expect(unfinishedLessons(lessons, listens, dictations, at('2026-11-27T21:00:00.000Z'))).toEqual([])
    // An old listen with a fresh dictation stays: the dictation keeps it.
    const mixed = { f: { next: 1, scores: [70], at: at('2026-11-26T08:00:00.000Z') } }
    expect(unfinishedLessons(lessons, listens, mixed, now).map((l) => l.id)).toEqual(['f', 'b', 'c'])
  })

  it('uses the later of the two when a lesson has both', () => {
    const both = { b: { next: 1, scores: [60], at: at('2026-11-26T08:00:00.000Z') } }
    expect(unfinishedLessons(lessons, listens, both, now).map((l) => l.id)).toEqual(['b', 'c'])
  })

  it('is empty without anything unfinished and does not change the input', () => {
    expect(unfinishedLessons(lessons, { a: listens.a }, {}, now)).toEqual([])
    expect(lessons.map((l) => l.id)).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
  })
})

describe('sorting by the place in the series', () => {
  const L = [
    { id: 'a', title: 'Lesson P2 : B', createdAt: 10 },
    { id: 'b', title: 'Lesson P10 : C', createdAt: 20 },
    { id: 'c', title: 'Lesson P1 : A', createdAt: 30 },
  ]
  it('by the number in the title, not by the day added, without changing the input', () => {
    expect(sortByLessonOrder(L, 'oldest').map((l) => l.id)).toEqual(['c', 'a', 'b']) // P1, P2, P10
    expect(sortByLessonOrder(L, 'newest').map((l) => l.id)).toEqual(['b', 'a', 'c'])
    expect(L.map((l) => l.id)).toEqual(['a', 'b', 'c'])
  })
  it('uses the explicit order when every lesson has one (titles without a number)', () => {
    const P = [
      { id: 'x', title: 'Zebra', order: 2 },
      { id: 'y', title: 'Apple', order: 3 },
      { id: 'z', title: 'Mango', order: 1 },
    ]
    expect(sortByLessonOrder(P, 'oldest').map((l) => l.id)).toEqual(['z', 'x', 'y'])
    expect(sortByLessonOrder(P, 'newest').map((l) => l.id)).toEqual(['y', 'x', 'z'])
    // one lesson without an order: back to the titles
    expect(sortByLessonOrder([...P, { id: 'w', title: 'Berry' }], 'oldest').map((l) => l.id)).toEqual(['y', 'w', 'z', 'x'])
  })
  it('the sort button goes default -> newest -> oldest -> default', () => {
    expect(nextSort(null)).toBe('newest')
    expect(nextSort('newest')).toBe('oldest')
    expect(nextSort('oldest')).toBeNull()
  })
})
