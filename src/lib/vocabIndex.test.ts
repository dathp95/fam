import { describe, expect, it } from 'vitest'
import { collectVocab, filterVocab } from './vocabIndex.ts'

const lessons = [
  { id: 'a', title: 'Lesson A', vocab: [{ word: 'Routine', meaning: 'thói quen', ipa: '/ruːˈtiːn/', example: 'A daily routine.' }, { word: 'apple', meaning: 'quả táo' }] },
  { id: 'b', title: 'Lesson B', vocab: [{ word: 'routine ', meaning: 'lịch trình', example: 'My routine.' }, { word: '  ', meaning: 'x' }] },
  { id: 'c', title: 'No vocab' },
]

describe('collectVocab', () => {
  const all = collectVocab(lessons)
  it('merges a word that appears in several lessons and sorts A–Z', () => {
    expect(all.map((e) => e.word)).toEqual(['apple', 'Routine'])
    const routine = all[1]
    expect(routine.meanings).toEqual(['thói quen', 'lịch trình'])
    expect(routine.ipa).toBe('/ruːˈtiːn/')
    expect(routine.examples).toEqual(['A daily routine.', 'My routine.'])
    expect(routine.lessons).toEqual([{ id: 'a', title: 'Lesson A' }, { id: 'b', title: 'Lesson B' }])
  })
  it('skips empty words and lessons without vocabulary', () => {
    expect(collectVocab([lessons[2]])).toEqual([])
  })
})

describe('filterVocab', () => {
  const all = collectVocab(lessons)
  it('finds by word and by meaning without accents, not by lesson title', () => {
    expect(filterVocab(all, 'rout').map((e) => e.word)).toEqual(['Routine'])
    expect(filterVocab(all, 'qua tao').map((e) => e.word)).toEqual(['apple'])
    expect(filterVocab(all, 'lesson b')).toEqual([])
  })
  it('returns everything for an empty query', () => {
    expect(filterVocab(all, '  ')).toHaveLength(2)
  })
})
