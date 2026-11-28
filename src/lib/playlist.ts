/** Pure logic of the listening queue: play order, repeat modes, what happens when a lesson ends. */

import { shuffle, type Random } from './pictures.ts'

/** off: stop after the last lesson; all: start again after the last lesson; one: repeat the current lesson. */
export type RepeatMode = 'off' | 'all' | 'one'

export const REPEAT_MODES: readonly RepeatMode[] = ['off', 'all', 'one']

export const isRepeatMode = (v: unknown): v is RepeatMode => typeof v === 'string' && (REPEAT_MODES as readonly string[]).includes(v)

/**
 * The one "play mode" button: off (play through once), all (start again after the last lesson),
 * one (repeat the current lesson) or shuffle (random order, going on and on). With a single lesson
 * only off and one exist; shuffle needs a list.
 */
export type PlayMode = RepeatMode | 'shuffle'

/** Label of a mode (tooltip and screen reader). */
export const MODE_LABEL: Record<PlayMode, string> = {
  off: 'Không lặp',
  all: 'Lặp cả danh sách',
  one: 'Lặp một bài',
  shuffle: 'Ngẫu nhiên',
}

/** The mode behind the two saved settings: shuffle wins over the repeat setting. */
export const modeOf = (repeat: RepeatMode, shuffleOn: boolean): PlayMode => (shuffleOn ? 'shuffle' : repeat)

/** A mode that makes sense for this queue: a single lesson cannot "repeat all" or shuffle. */
export function modeFor(mode: PlayMode, queueLength: number): PlayMode {
  if (queueLength > 1) return mode
  return mode === 'one' || mode === 'all' ? 'one' : 'off'
}

/** The mode after pressing the button: off -> all -> one -> shuffle -> off; a single lesson: off -> one -> off. */
export function nextMode(mode: PlayMode, queueLength: number): PlayMode {
  const current = modeFor(mode, queueLength)
  if (queueLength <= 1) return current === 'off' ? 'one' : 'off'
  return current === 'off' ? 'all' : current === 'all' ? 'one' : current === 'one' ? 'shuffle' : 'off'
}

/** The saved settings of a mode (shuffle goes on and on, so it also repeats the whole list). */
export const settingsOf = (mode: PlayMode): { repeat: RepeatMode; shuffle: boolean } =>
  mode === 'shuffle' ? { repeat: 'all', shuffle: true } : { repeat: mode, shuffle: false }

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
