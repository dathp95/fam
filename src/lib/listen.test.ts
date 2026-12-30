import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  activeSentenceIndex,
  clampTime,
  DEFAULT_LISTEN_PREFS,
  formatDuration,
  formatCountdown,
  formatRate,
  loadListenPrefs,
  nextSentenceStart,
  parseListenPrefs,
  previousSentenceStart,
  reachedEnd,
  saveListenPrefs,
  sleepRemaining,
  SLEEP_MINUTES,
  SPEEDS,
} from './listen.ts'

const S = [
  { start: 1, end: 3 },
  { start: 4, end: 6 },
  { start: 6, end: 9 },
]

describe('formatDuration', () => {
  it('formats seconds as m:ss', () => {
    expect(formatDuration(0)).toBe('0:00')
    expect(formatDuration(9)).toBe('0:09')
    expect(formatDuration(95)).toBe('1:35')
    expect(formatDuration(600)).toBe('10:00')
  })
  it('rounds and survives bad input', () => {
    expect(formatDuration(59.6)).toBe('1:00')
    expect(formatDuration(Number.NaN)).toBe('0:00')
    expect(formatDuration(-5)).toBe('0:00')
  })
})

describe('activeSentenceIndex', () => {
  it('is -1 before the first sentence and for bad times', () => {
    expect(activeSentenceIndex(S, 0)).toBe(-1)
    expect(activeSentenceIndex(S, 0.99)).toBe(-1)
    expect(activeSentenceIndex(S, Number.NaN)).toBe(-1)
    expect(activeSentenceIndex([], 5)).toBe(-1)
  })

  it('picks the sentence that contains the time, including its start', () => {
    expect(activeSentenceIndex(S, 1)).toBe(0)
    expect(activeSentenceIndex(S, 2.9)).toBe(0)
    expect(activeSentenceIndex(S, 4)).toBe(1)
    expect(activeSentenceIndex(S, 7)).toBe(2)
  })

  it('keeps the previous sentence active in a gap', () => {
    expect(activeSentenceIndex(S, 3)).toBe(0)
    expect(activeSentenceIndex(S, 3.9)).toBe(0)
  })

  it('stays on the last sentence after its end', () => {
    expect(activeSentenceIndex(S, 9)).toBe(2)
    expect(activeSentenceIndex(S, 500)).toBe(2)
  })

  it('works for a single sentence and for many (binary search)', () => {
    expect(activeSentenceIndex([{ start: 0, end: 2 }], 1)).toBe(0)
    const many = Array.from({ length: 1000 }, (_, i) => ({ start: i * 2, end: i * 2 + 1.5 }))
    for (const i of [0, 1, 499, 998, 999]) expect(activeSentenceIndex(many, i * 2 + 0.1)).toBe(i)
    expect(activeSentenceIndex(many, 1999)).toBe(999)
  })
})

describe('previousSentenceStart / nextSentenceStart', () => {
  it('previous restarts the current sentence after a while, otherwise goes to the one before', () => {
    expect(previousSentenceStart(S, 5.5)).toBe(1) // exactly RESTART_AFTER into sentence 2: still goes back
    expect(previousSentenceStart(S, 5.9)).toBe(4) // restart
    expect(previousSentenceStart(S, 4.5)).toBe(1) // just started: the previous one
    expect(previousSentenceStart(S, 1.2)).toBe(1) // first sentence: its own start
  })

  it('previous goes to 0 before the first sentence and for no sentences', () => {
    expect(previousSentenceStart(S, 0.5)).toBe(0)
    expect(previousSentenceStart([], 3)).toBe(0)
  })

  it('next goes to the following sentence, from a gap or before the first, and is null at the last', () => {
    expect(nextSentenceStart(S, 2)).toBe(4)
    expect(nextSentenceStart(S, 3.5)).toBe(4) // gap: still sentence 1
    expect(nextSentenceStart(S, 0)).toBe(1) // before the first one
    expect(nextSentenceStart(S, 8)).toBeNull()
    expect(nextSentenceStart([], 1)).toBeNull()
  })
})

describe('reachedEnd', () => {
  it('is true from the end of the last sentence', () => {
    expect(reachedEnd(S, 8.9, 10)).toBe(false)
    expect(reachedEnd(S, 8.96, 10)).toBe(true)
    expect(reachedEnd(S, 9.5, 10)).toBe(true)
  })
  it('uses the audio length when it ends before the last sentence', () => {
    expect(reachedEnd(S, 8.99, 8.99)).toBe(true)
  })
  it('is false without sentences or for a bad time', () => {
    expect(reachedEnd([], 5, 10)).toBe(false)
    expect(reachedEnd(S, Number.NaN, 10)).toBe(false)
  })
  it('ignores an unknown duration', () => {
    expect(reachedEnd(S, 9, 0)).toBe(true)
    expect(reachedEnd(S, 5, 0)).toBe(false)
  })
})

describe('clampTime', () => {
  it('keeps time inside the audio', () => {
    expect(clampTime(-3, 10)).toBe(0)
    expect(clampTime(4, 10)).toBe(4)
    expect(clampTime(12, 10)).toBe(10)
    expect(clampTime(12, 0)).toBe(12)
    expect(clampTime(Number.NaN, 10)).toBe(0)
  })
})

describe('speeds', () => {
  it('formats like the speed button', () => {
    expect(formatRate(1)).toBe('1x')
    expect(formatRate(2)).toBe('2x')
    expect(formatRate(0.25)).toBe('0.25x')
    expect(formatRate(1.75)).toBe('1.75x')
    expect(formatRate(0.9)).toBe('0.9x')
  })
  it('offers 0.25 to 2.0 in increasing order including normal speed', () => {
    expect(SPEEDS[0]).toBe(0.25)
    expect(SPEEDS.at(-1)).toBe(2)
    expect(SPEEDS).toContain(1)
    expect([...SPEEDS].sort((a, b) => a - b)).toEqual([...SPEEDS])
  })
})

describe('listen prefs', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('default to subtitles on at normal speed', () => {
    expect(DEFAULT_LISTEN_PREFS).toEqual({ showText: true, showPinyin: true, showSub: true, subLang: 'vi', rate: 1, shadowFactor: 1.3, textSize: 0, repeat: 'off', shuffle: false })
    expect(parseListenPrefs(null)).toEqual(DEFAULT_LISTEN_PREFS)
    expect(parseListenPrefs([])).toEqual(DEFAULT_LISTEN_PREFS)
  })

  it('keep valid values and replace wrong ones', () => {
    expect(parseListenPrefs({ showText: false, showPinyin: false, showSub: false, subLang: 'zh', rate: 1.5, repeat: 'all', shuffle: true })).toEqual({
      showText: false,
      showPinyin: false,
      showSub: false,
      subLang: 'zh',
      rate: 1.5,
      shadowFactor: 1.3,
      textSize: 0,
      repeat: 'all',
      shuffle: true,
    })
    expect(parseListenPrefs({ shadowFactor: 2 }).shadowFactor).toBe(2)
    expect(parseListenPrefs({ shadowFactor: 1.7 }).shadowFactor).toBe(1.3) // not one of SHADOW_FACTORS
    expect(parseListenPrefs({ shadowFactor: '2' }).shadowFactor).toBe(1.3)
    expect(parseListenPrefs({ textSize: 2 }).textSize).toBe(2)
    expect(parseListenPrefs({ textSize: 3 }).textSize).toBe(0) // beyond TEXT_SIZES
    expect(parseListenPrefs({ textSize: 1.5 }).textSize).toBe(0)
    expect(parseListenPrefs({ textSize: '1' }).textSize).toBe(0)
    expect(parseListenPrefs({ repeat: 'loop', shuffle: 'yes' })).toEqual(DEFAULT_LISTEN_PREFS)
    expect(parseListenPrefs({ showText: 'no', showSub: 1, subLang: 'Chinese!', rate: 3 })).toEqual(DEFAULT_LISTEN_PREFS)
    expect(parseListenPrefs({ showVi: false })).toEqual({ ...DEFAULT_LISTEN_PREFS, showSub: false }) // older saved name
    expect(parseListenPrefs({ rate: 1.23 }).rate).toBe(1)
    expect(parseListenPrefs({ showPinyin: 'yes' }).showPinyin).toBe(true)
  })

  it('round-trip through localStorage and survive broken storage', () => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    })
    const saved = { showText: false, showPinyin: false, showSub: true, subLang: 'fr', rate: 0.8, shadowFactor: 2, textSize: 2, repeat: 'one' as const, shuffle: true }
    saveListenPrefs(saved)
    expect(store.has('fam.listen.prefs')).toBe(true)
    expect(loadListenPrefs()).toEqual(saved)
    store.set('fam.listen.prefs', '{not json')
    expect(loadListenPrefs()).toEqual(DEFAULT_LISTEN_PREFS)
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    })
    expect(loadListenPrefs()).toEqual(DEFAULT_LISTEN_PREFS)
    expect(() => saveListenPrefs(DEFAULT_LISTEN_PREFS)).not.toThrow()
  })
})

describe('sleep timer', () => {
  it('offers 5 to 60 minutes in increasing order', () => {
    expect(SLEEP_MINUTES[0]).toBe(5)
    expect(SLEEP_MINUTES).toContain(10)
    expect(SLEEP_MINUTES).toContain(15)
    expect([...SLEEP_MINUTES].sort((a, b) => a - b)).toEqual([...SLEEP_MINUTES])
  })
  it('counts the time left and never goes below zero', () => {
    expect(sleepRemaining(10_000, 4_000)).toBe(6_000)
    expect(sleepRemaining(10_000, 10_000)).toBe(0)
    expect(sleepRemaining(10_000, 99_000)).toBe(0)
  })
  it('formats the countdown as m:ss, rounding up', () => {
    expect(formatCountdown(5 * 60_000)).toBe('5:00')
    expect(formatCountdown(9_001)).toBe('0:10')
    expect(formatCountdown(0)).toBe('0:00')
    expect(formatCountdown(-5)).toBe('0:00')
  })
})
