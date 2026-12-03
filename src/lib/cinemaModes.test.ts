import { describe, expect, it } from 'vitest'
import { countsListen, hasSteps, isShadowStep, lastStep, viewOfStep } from './cinemaModes.ts'

describe('cinema special modes', () => {
  it('A has four steps and M has five', () => {
    expect(lastStep('A')).toBe(3)
    expect(lastStep('M')).toBe(4)
    expect(lastStep('F')).toBe(-1)
    expect(hasSteps('F')).toBe(false)
    expect(hasSteps('A') && hasSteps('M')).toBe(true)
  })
  it('walks EN, EN + VN, VN, none', () => {
    expect([0, 1, 2, 3].map(viewOfStep)).toEqual([
      { en: true, vi: false },
      { en: true, vi: true },
      { en: false, vi: true },
      { en: false, vi: false },
    ])
  })
  it('only M has a shadow step, the last one', () => {
    expect(isShadowStep('M', 4)).toBe(true)
    expect(isShadowStep('M', 3)).toBe(false)
    expect(isShadowStep('A', 4)).toBe(false)
  })
  it('only the normal mode counts a listen', () => {
    expect(countsListen('none')).toBe(true)
    expect(['F', 'A', 'M'].some((m) => countsListen(m as 'F'))).toBe(false)
  })
})
