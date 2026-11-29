import { describe, expect, it } from 'vitest'
import { LISTEN_XP } from './progress.ts'
import { MAX_PAUSE_MS, MIN_PAUSE_MS, SHADOW_FACTOR, SHADOW_XP, shadowPauseMs, shadowStep } from './shadow.ts'

const S = [
  { start: 0, end: 2 },
  { start: 1.85, end: 5 }, // overlaps the first one by 0.15 s, like the real lessons
  { start: 5.5, end: 6 },
]

describe('shadow constants', () => {
  it('the pause is 1.3 times the sentence and the XP twice a listen', () => {
    expect(SHADOW_FACTOR).toBe(1.3)
    expect(SHADOW_XP).toBe(LISTEN_XP * 2)
  })
})

describe('shadowPauseMs', () => {
  it('is 1.3 times the length of the sentence', () => {
    expect(shadowPauseMs({ start: 10, end: 14 }, 1)).toBe(5200)
  })
  it('follows the playback rate: a slower playback takes longer, so the pause is longer', () => {
    expect(shadowPauseMs({ start: 0, end: 3 }, 0.5)).toBe(7800)
    expect(shadowPauseMs({ start: 0, end: 3 }, 2)).toBe(1950)
  })
  it('uses the factor the learner chose', () => {
    expect(shadowPauseMs({ start: 0, end: 4 }, 1, 2)).toBe(8000)
    expect(shadowPauseMs({ start: 0, end: 4 }, 1, 1)).toBe(4000)
    expect(shadowPauseMs({ start: 0, end: 4 }, 1, 0)).toBe(5200) // a bad factor falls back to 1.3
  })
  it('has a minimum for very short sentences and a maximum for very long ones', () => {
    expect(shadowPauseMs({ start: 0, end: 0.3 }, 1)).toBe(MIN_PAUSE_MS)
    expect(shadowPauseMs({ start: 0, end: 60 }, 1)).toBe(MAX_PAUSE_MS)
  })
  it('survives bad input', () => {
    expect(shadowPauseMs({ start: 5, end: 5 }, 1)).toBe(MIN_PAUSE_MS)
    expect(shadowPauseMs({ start: 5, end: 3 }, 1)).toBe(MIN_PAUSE_MS)
    expect(shadowPauseMs({ start: 0, end: 4 }, 0)).toBe(5200)
    expect(shadowPauseMs({ start: 0, end: 4 }, Number.NaN)).toBe(5200)
  })
})

describe('shadowStep', () => {
  it('starts following the sentence at the playback time', () => {
    expect(shadowStep(S, -1, 0.5)).toEqual({ cur: 0, ended: false })
  })
  it('reports the end of the sentence being followed', () => {
    expect(shadowStep(S, 0, 1.9)).toEqual({ cur: 0, ended: false })
    expect(shadowStep(S, 0, 1.98)).toEqual({ cur: 0, ended: true }) // within the 0.03 s slack
    expect(shadowStep(S, 0, 2.1)).toEqual({ cur: 0, ended: true })
  })
  it('keeps following the same sentence while it overlaps the next one', () => {
    // At 1.9 s the next sentence has started (1.85) but the first one has not ended yet (2.0).
    expect(shadowStep(S, 0, 1.9).cur).toBe(0)
  })
  it('a jump forward or back re-targets the sentence without pausing', () => {
    expect(shadowStep(S, 0, 5.6)).toEqual({ cur: 2, ended: false })
    expect(shadowStep(S, 2, 0.2)).toEqual({ cur: 0, ended: false })
  })
  it('a small overshoot past the end is still the end of that sentence, not a jump', () => {
    expect(shadowStep(S, 0, 2.4)).toEqual({ cur: 0, ended: true })
  })
  it('without sentences or a time there is nothing to follow', () => {
    expect(shadowStep([], 0, 1)).toEqual({ cur: -1, ended: false })
    expect(shadowStep(S, 0, Number.NaN)).toEqual({ cur: -1, ended: false })
  })
  it('a stale index (a shorter lesson) starts again from the time', () => {
    expect(shadowStep(S, 9, 5.7)).toEqual({ cur: 2, ended: false })
  })
})
