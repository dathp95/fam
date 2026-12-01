import { describe, expect, it } from 'vitest'
import { matchesQuery, normalizeText } from './search.ts'

describe('normalizeText', () => {
  it('drops case and accents', () => {
    expect(normalizeText('Chép Chính Tả Đồ ăn')).toBe('chep chinh ta do an')
  })
})

describe('matchesQuery', () => {
  it('matches everything for an empty query', () => {
    expect(matchesQuery('', 'x')).toBe(true)
    expect(matchesQuery('   ', 'x')).toBe(true)
  })
  it('ignores case and accents on both sides', () => {
    expect(matchesQuery('FOOD', 'Lesson A2-11 : Food and Meals')).toBe(true)
    expect(matchesQuery('chep', 'Chép chính tả')).toBe(true)
    expect(matchesQuery('đồ', 'do an')).toBe(true)
  })
  it('needs every word, in any order, in the title or the other texts', () => {
    expect(matchesQuery('meals food', 'Food and Meals')).toBe(true)
    expect(matchesQuery('food ielts', 'Food and Meals', 'IELTS')).toBe(true)
    expect(matchesQuery('food zebra', 'Food and Meals')).toBe(false)
  })
})
