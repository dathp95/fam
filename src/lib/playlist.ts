/** Pure logic of the listening queue: play order, repeat modes, what happens when a lesson ends. */

import { shuffle, type Random } from './pictures.ts'

/** off: stop after the last lesson; all: start again after the last lesson; one: repeat the current lesson. */
export type RepeatMode = 'off' | 'all' | 'one'

export const REPEAT_MODES: readonly RepeatMode[] = ['off', 'all', 'one']

export const isRepeatMode = (v: unknown): v is RepeatMode => typeof v === 'string' && (REPEAT_MODES as readonly string[]).includes(v)

/** Label of the repeat button for a mode. */
export const REPEAT_LABEL: Record<RepeatMode, string> = { off: 'Tắt', all: 'Cả danh sách', one: 'Một bài' }

/**
 * The mode after pressing the repeat button: off -> all -> one -> off. With a single lesson there is
 * no difference between "all" and "one", so it goes off -> one -> off.
 */
export function nextRepeat(mode: RepeatMode, queueLength: number): RepeatMode {
  if (queueLength <= 1) return mode === 'off' ? 'one' : 'off'
  return mode === 'off' ? 'all' : mode === 'all' ? 'one' : 'off'
}

/** A repeat mode that makes sense for this queue (a single lesson cannot "repeat all"). */
export const repeatFor = (mode: RepeatMode, queueLength: number): RepeatMode => (queueLength <= 1 && mode === 'all' ? 'one' : mode)

/**
 * Play order as indexes into the queue. In order: 0..n-1. Shuffled: the lesson being played comes
 * first, the others follow in random order, so turning shuffle on never changes what is playing.
 */
export function makeOrder(n: number, current: number, doShuffle: boolean, random: Random = Math.random): number[] {
  if (n <= 0) return []
  const cur = Math.min(Math.max(current, 0), n - 1)
  if (!doShuffle) return Array.from({ length: n }, (_, i) => i)
  const rest = shuffle(n - 1, random).map((i) => (i >= cur ? i + 1 : i))
  return [cur, ...rest]
}

/** Position in `order` of queue index `index` (-1 when absent). */
export const positionOf = (order: readonly number[], index: number): number => order.indexOf(index)

export type AfterEnd = { kind: 'replay' } | { kind: 'goto'; pos: number } | { kind: 'stop' }

/** What to do when the audio of the lesson at `pos` has ended. */
export function afterEnd(length: number, pos: number, repeat: RepeatMode): AfterEnd {
  if (repeat === 'one' || length <= 1) return repeat === 'off' ? { kind: 'stop' } : { kind: 'replay' }
  if (pos + 1 < length) return { kind: 'goto', pos: pos + 1 }
  return repeat === 'all' ? { kind: 'goto', pos: 0 } : { kind: 'stop' }
}

/**
 * Position for the "previous / next lesson" buttons, or null when there is none. Going past an end
 * wraps around only when repeat is on.
 */
export function stepPosition(length: number, pos: number, dir: 1 | -1, repeat: RepeatMode): number | null {
  if (length <= 1) return null
  const to = pos + dir
  if (to >= 0 && to < length) return to
  return repeat === 'off' ? null : (to + length) % length
}
