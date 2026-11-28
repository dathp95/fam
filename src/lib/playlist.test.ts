import { describe, expect, it } from 'vitest'
import { afterEnd, isRepeatMode, makeOrder, modeFor, modeOf, MODE_LABEL, nextMode, positionOf, settingsOf, stepPosition } from './playlist.ts'

const seq = (...values: number[]) => {
  let i = 0
  return () => values[i++ % values.length]
}

describe('play modes', () => {
  it('cycles off -> all -> one -> shuffle -> off for a list', () => {
    expect(nextMode('off', 3)).toBe('all')
    expect(nextMode('all', 3)).toBe('one')
    expect(nextMode('one', 3)).toBe('shuffle')
    expect(nextMode('shuffle', 3)).toBe('off')
  })
  it('never offers shuffle (or "all") for a single lesson: off -> one -> off', () => {
    expect(nextMode('off', 1)).toBe('one')
    expect(nextMode('one', 1)).toBe('off')
    expect(nextMode('all', 1)).toBe('off')
    expect(nextMode('shuffle', 1)).toBe('one') // a saved shuffle shows as "off" for one lesson, so the next press is "one"
  })
  it('modeFor turns a mode that does not fit the queue into one that does', () => {
    expect(modeFor('shuffle', 1)).toBe('off')
    expect(modeFor('all', 1)).toBe('one')
    expect(modeFor('one', 1)).toBe('one')
    expect(modeFor('shuffle', 2)).toBe('shuffle')
    expect(modeFor('all', 2)).toBe('all')
  })
  it('modeOf and settingsOf go back and forth', () => {
    expect(modeOf('off', false)).toBe('off')
    expect(modeOf('one', false)).toBe('one')
    expect(modeOf('off', true)).toBe('shuffle')
    expect(modeOf('all', true)).toBe('shuffle')
    for (const mode of ['off', 'all', 'one', 'shuffle'] as const) {
      const s = settingsOf(mode)
      expect(modeOf(s.repeat, s.shuffle)).toBe(mode)
    }
    expect(settingsOf('shuffle')).toEqual({ repeat: 'all', shuffle: true })
  })
  it('names every mode', () => {
    expect(MODE_LABEL.shuffle).toBe('Ngẫu nhiên')
    expect(Object.keys(MODE_LABEL).sort()).toEqual(['all', 'off', 'one', 'shuffle'])
  })
  it('recognises valid repeat modes only', () => {
    expect(isRepeatMode('all')).toBe(true)
    expect(isRepeatMode('loop')).toBe(false)
    expect(isRepeatMode(3)).toBe(false)
  })
})

describe('makeOrder', () => {
  it('is 0..n-1 without shuffle, and empty for no lessons', () => {
    expect(makeOrder(4, 2, false)).toEqual([0, 1, 2, 3])
    expect(makeOrder(0, 0, true)).toEqual([])
  })

  it('puts the current lesson first when shuffled and keeps every lesson exactly once', () => {
    for (const cur of [0, 1, 4]) {
      const order = makeOrder(5, cur, true, Math.random)
      expect(order[0]).toBe(cur)
      expect([...order].sort()).toEqual([0, 1, 2, 3, 4])
    }
  })

  it('is reproducible with a given random source', () => {
    expect(makeOrder(4, 1, true, seq(0, 0, 0))).toEqual(makeOrder(4, 1, true, seq(0, 0, 0)))
  })

  it('handles a single lesson and a current index out of range', () => {
    expect(makeOrder(1, 0, true)).toEqual([0])
    expect(makeOrder(3, 9, true)[0]).toBe(2)
    expect(makeOrder(3, -4, true)[0]).toBe(0)
  })

  it('positionOf finds where a lesson is in the order', () => {
    expect(positionOf([2, 0, 1], 0)).toBe(1)
    expect(positionOf([2, 0, 1], 5)).toBe(-1)
  })
})

describe('afterEnd', () => {
  it('goes to the next lesson in the middle of the list', () => {
    expect(afterEnd(3, 0, 'off')).toEqual({ kind: 'goto', pos: 1 })
    expect(afterEnd(3, 1, 'all')).toEqual({ kind: 'goto', pos: 2 })
  })
  it('stops after the last lesson unless repeating all', () => {
    expect(afterEnd(3, 2, 'off')).toEqual({ kind: 'stop' })
    expect(afterEnd(3, 2, 'all')).toEqual({ kind: 'goto', pos: 0 })
  })
  it('repeat one replays the lesson wherever it is', () => {
    expect(afterEnd(3, 0, 'one')).toEqual({ kind: 'replay' })
    expect(afterEnd(3, 2, 'one')).toEqual({ kind: 'replay' })
  })
  it('a single lesson stops, or replays when repeating', () => {
    expect(afterEnd(1, 0, 'off')).toEqual({ kind: 'stop' })
    expect(afterEnd(1, 0, 'one')).toEqual({ kind: 'replay' })
    expect(afterEnd(1, 0, 'all')).toEqual({ kind: 'replay' })
  })
})

describe('stepPosition', () => {
  it('moves one lesson, and stops at the ends when repeat is off', () => {
    expect(stepPosition(3, 1, 1, 'off')).toBe(2)
    expect(stepPosition(3, 1, -1, 'off')).toBe(0)
    expect(stepPosition(3, 2, 1, 'off')).toBeNull()
    expect(stepPosition(3, 0, -1, 'off')).toBeNull()
  })
  it('wraps around when repeat is on', () => {
    expect(stepPosition(3, 2, 1, 'all')).toBe(0)
    expect(stepPosition(3, 0, -1, 'all')).toBe(2)
    expect(stepPosition(3, 2, 1, 'one')).toBe(0)
  })
  it('has no other lesson to go to with a single lesson', () => {
    expect(stepPosition(1, 0, 1, 'all')).toBeNull()
    expect(stepPosition(0, 0, 1, 'off')).toBeNull()
  })
})
