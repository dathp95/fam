import { describe, expect, it } from 'vitest'
import { parseMusic, pickTrack } from './music.ts'

describe('parseMusic', () => {
  it('keeps good entries and drops bad ones', () => {
    const list = parseMusic([
      { id: 'a', title: 'Calm', file: 'calm.mp3', credit: 'CC0' },
      { id: 'a', title: 'Dup', file: 'dup.mp3' },
      { id: 'b', title: 'Bad file', file: '../x.mp3' },
      { id: 'c', title: ' ', file: 'c.mp3' },
      { id: 'd', title: 'No credit', file: 'd.ogg' },
      null,
    ])
    expect(list.map((t) => t.id)).toEqual(['a', 'd'])
    expect(list[1].credit).toBe('')
  })
  it('accepts only an array', () => {
    expect(parseMusic({})).toEqual([])
  })
})

describe('pickTrack', () => {
  it('picks at random but never the track played last', () => {
    for (let r = 0; r < 1; r += 0.05) {
      const n = pickTrack(2, 5, () => r)
      expect(n).toBeGreaterThanOrEqual(0)
      expect(n).toBeLessThan(5)
      expect(n).not.toBe(2)
    }
    expect(pickTrack(-1, 3, () => 0.99)).toBe(2)
    expect(pickTrack(-1, 3, () => 0)).toBe(0)
  })
  it('copes with one track or none', () => {
    expect(pickTrack(0, 1)).toBe(0)
    expect(pickTrack(-1, 0)).toBe(-1)
  })
})
