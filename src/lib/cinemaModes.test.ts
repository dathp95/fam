import { describe, expect, it } from 'vitest'
import { countsListen, hasSteps, isShadowStep, lastStep, stepKind, viewOfStep } from './cinemaModes.ts'

describe('cinema special modes', () => {
  it('F has three steps, A four and M five', () => {
    expect(lastStep('F')).toBe(2)
    expect(lastStep('A')).toBe(3)
    expect(lastStep('M')).toBe(4)
    expect(lastStep('none')).toBe(-1)
    expect(hasSteps('none')).toBe(false)
    expect(['F', 'A', 'M'].every((m) => hasSteps(m as 'F'))).toBe(true)
  })
  it('F walks EN, EN + VN, VN', () => {
    expect([0, 1, 2].map((n) => viewOfStep('F', n))).toEqual([
      { en: true, vi: false },
      { en: true, vi: true },
      { en: false, vi: true },
    ])
  })
  it('A walks EN, EN + VN, VN, none', () => {
    expect([0, 1, 2, 3].map((n) => viewOfStep('A', n))).toEqual([
      { en: true, vi: false },
      { en: true, vi: true },
      { en: false, vi: true },
      { en: false, vi: false },
    ])
  })
  it('M walks EN, EN + VN, VN, shadow with EN + VN, then none', () => {
    expect([0, 1, 2, 3, 4].map((n) => viewOfStep('M', n))).toEqual([
      { en: true, vi: false },
      { en: true, vi: true },
      { en: false, vi: true },
      { en: true, vi: true },
      { en: false, vi: false },
    ])
  })
  it('only the fourth step of M is the shadow one', () => {
    expect([0, 1, 2, 3, 4].map((n) => isShadowStep('M', n))).toEqual([false, false, false, true, false])
    expect(isShadowStep('A', 3)).toBe(false)
  })
  it('only the normal mode counts a listen', () => {
    expect(countsListen('none')).toBe(true)
    expect(['F', 'A', 'M'].some((m) => countsListen(m as 'F'))).toBe(false)
  })
})

describe('stepKind', () => {
  it('names each step of F, A and M', () => {
    expect([0, 1, 2].map((n) => stepKind('F', n))).toEqual(['en', 'both', 'vi'])
    expect([0, 1, 2, 3].map((n) => stepKind('A', n))).toEqual(['en', 'both', 'vi', 'none'])
    expect([0, 1, 2, 3, 4].map((n) => stepKind('M', n))).toEqual(['en', 'both', 'vi', 'shadow', 'none'])
  })
})
