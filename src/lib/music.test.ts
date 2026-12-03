import { describe, expect, it } from 'vitest'
import { parseMusic, parseMusicVolume, pickTrack } from './music.ts'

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
  it('goes to the next track each time and wraps around', () => {
    expect(pickTrack(-1, 2)).toBe(0)
    expect(pickTrack(0, 2)).toBe(1)
    expect(pickTrack(1, 2)).toBe(0)
    expect(pickTrack(-1, 0)).toBe(-1)
  })
})

describe('parseMusicVolume', () => {
  it('clamps to 0..1 and falls back to full volume', () => {
    expect(parseMusicVolume('0.4')).toBe(0.4)
    expect(parseMusicVolume('7')).toBe(1)
    expect(parseMusicVolume(-1)).toBe(0)
    expect(parseMusicVolume(null)).toBe(1)
    expect(parseMusicVolume('abc')).toBe(1)
  })
})
