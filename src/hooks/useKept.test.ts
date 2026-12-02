import { beforeEach, describe, expect, it } from 'vitest'
import { forgetKept, keepValue, keptValue } from './useKept.ts'

describe('kept screen state', () => {
  beforeEach(forgetKept)
  it('gives the initial value until something is kept', () => {
    expect(keptValue('home.sort', null)).toBeNull()
  })
  it('gives back the last kept value (also falsy ones), per key', () => {
    keepValue('home.sort', 'oldest')
    keepValue('home.open', false)
    expect(keptValue('home.sort', null)).toBe('oldest')
    expect(keptValue('home.open', true)).toBe(false)
    expect(keptValue('home.other', 'x')).toBe('x')
  })
  it('forgetKept starts fresh', () => {
    keepValue('home.sort', 'newest')
    forgetKept()
    expect(keptValue('home.sort', null)).toBeNull()
  })
})
