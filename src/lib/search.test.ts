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
  it('looks for the phrase as typed, in order, in one text', () => {
    expect(matchesQuery('food and', 'Food and Meals')).toBe(true)
    expect(matchesQuery('meals food', 'Food and Meals')).toBe(false)
    expect(matchesQuery('food zebra', 'Food and Meals')).toBe(false)
    expect(matchesQuery('ielts', 'Food and Meals', 'IELTS')).toBe(true)
    expect(matchesQuery('  food    and ', 'Food and Meals')).toBe(true) // extra spaces do not matter
  })
  it('"part 1" finds Part 1 but not a title that only has a 1 somewhere else', () => {
    expect(matchesQuery('part 1', 'CAM 19 - Test 1 - Part 1: School Visits to a Nature Park')).toBe(true)
    expect(matchesQuery('part 1', 'CAM 19 - Test 1 - Part 2: Twinning Association and Farley House')).toBe(false)
    expect(matchesQuery('part 1', 'CAM 19 - Test 2 - Part 3: Food Projects')).toBe(false)
    expect(matchesQuery('part 1:', 'CAM 19 - Test 2 - Part 1: Joining a Guitar Group')).toBe(true)
    // punctuation between words does not matter: " - " and ":" are just spaces
    expect(matchesQuery('test 2 part 1', 'CAM 19 - Test 2 - Part 1: Joining')).toBe(true)
    expect(matchesQuery('test 2 - part 1', 'CAM 19 - Test 2 - Part 1: Joining')).toBe(true)
    expect(matchesQuery('test 1 part 2', 'CAM 19 - Test 2 - Part 1: Joining')).toBe(false)
  })
})
