import { describe, expect, it } from 'vitest'
import { isPermutation, randomIndex, shuffle } from './random.ts'

/** Deterministic "random" source that cycles through the given values. */
const seq = (...values: number[]) => {
  let i = 0
  return () => values[i++ % values.length]
}

describe('randomIndex', () => {
  it('maps [0, 1) to 0..length-1', () => {
    expect(randomIndex(4, () => 0)).toBe(0)
    expect(randomIndex(4, () => 0.5)).toBe(2)
    expect(randomIndex(4, () => 0.999)).toBe(3)
  })
  it('never goes out of range even if random() returns 1', () => {
    expect(randomIndex(4, () => 1)).toBe(3)
  })
})

describe('shuffle', () => {
  it('returns a permutation of 0..n-1', () => {
    for (const r of [seq(0), seq(0.999), seq(0.1, 0.9, 0.4, 0.7, 0.2), Math.random]) {
      expect(isPermutation(shuffle(6, r), 6)).toBe(true)
    }
  })
  it('is deterministic for a given random source', () => {
    expect(shuffle(6, seq(0))).toEqual([1, 2, 3, 4, 5, 0])
    expect(shuffle(6, seq(0.999))).toEqual([0, 1, 2, 3, 4, 5])
    expect(shuffle(6, seq(0.3, 0.8, 0.1))).toEqual(shuffle(6, seq(0.3, 0.8, 0.1)))
  })
  it('handles tiny sizes', () => {
    expect(shuffle(0, seq(0))).toEqual([])
    expect(shuffle(1, seq(0))).toEqual([0])
  })
})

describe('isPermutation', () => {
  it('accepts each of 0..n-1 exactly once', () => {
    expect(isPermutation([2, 0, 1], 3)).toBe(true)
  })
  it('rejects repeats, gaps, wrong length and non-arrays', () => {
    expect(isPermutation([0, 0, 1], 3)).toBe(false)
    expect(isPermutation([0, 1, 3], 3)).toBe(false)
    expect(isPermutation([0, 1], 3)).toBe(false)
    expect(isPermutation('012', 3)).toBe(false)
    expect(isPermutation([0, 1.5, 2], 3)).toBe(false)
  })
})
