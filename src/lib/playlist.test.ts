import { describe, expect, it } from 'vitest'
import { afterEnd, isRepeatMode, makeOrder, nextRepeat, positionOf, repeatFor, stepPosition } from './playlist.ts'

const seq = (...values: number[]) => {
  let i = 0
  return () => values[i++ % values.length]
}

describe('repeat modes', () => {
  it('cycles off -> all -> one -> off for a list', () => {
    expect(nextRepeat('off', 3)).toBe('all')
    expect(nextRepeat('all', 3)).toBe('one')
    expect(nextRepeat('one', 3)).toBe('off')
  })
  it('cycles off -> one -> off for a single lesson', () => {
    expect(nextRepeat('off', 1)).toBe('one')
    expect(nextRepeat('one', 1)).toBe('off')
    expect(nextRepeat('all', 1)).toBe('off')
  })
  it('turns "all" into "one" when there is only one lesson', () => {
    expect(repeatFor('all', 1)).toBe('one')
    expect(repeatFor('all', 2)).toBe('all')
    expect(repeatFor('off', 1)).toBe('off')
  })
  it('recognises valid modes only', () => {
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
