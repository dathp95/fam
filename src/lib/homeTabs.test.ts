import { describe, expect, it } from 'vitest'
import { currentLesson, defaultTab, HOME_TABS, LISTEN_TABS, nextSort, orderedLessons, recentLessons, sortByLessonOrder, stepTab, tabsFor } from './homeTabs.ts'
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

describe('recentLessons', () => {
  const lessons = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }]
  const listens = {
    a: { count: 1, last: '2026-11-20T10:00:00.000Z' },
    b: { count: 0, last: '2026-11-22T10:00:00.000Z', position: 30 },
    c: { count: 3, last: '2026-11-21T10:00:00.000Z' },
    gone: { count: 1, last: '2026-11-23T10:00:00.000Z' },
  }

  it('lists listened lessons, newest first, skipping unknown ids and untouched lessons', () => {
    expect(recentLessons(lessons, listens).map((l) => l.id)).toEqual(['b', 'c', 'a'])
  })

  it('is empty without listens and does not change the input', () => {
    expect(recentLessons(lessons, {})).toEqual([])
    expect(lessons.map((l) => l.id)).toEqual(['a', 'b', 'c', 'd'])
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
  it('recentLessons can list the least recently listened first', () => {
    const listens = { a: { count: 1, last: '2026-01-02' }, b: { count: 1, last: '2026-01-03' }, c: { count: 1, last: '2026-01-01' } }
    expect(recentLessons(L, listens as never, 'oldest').map((l) => l.id)).toEqual(['c', 'a', 'b'])
    expect(recentLessons(L, listens as never).map((l) => l.id)).toEqual(['b', 'a', 'c'])
  })
})
