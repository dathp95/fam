/**
 * Shadowing ("nói theo"): the player stops after each sentence for as long as the learner needs to
 * say it back, then goes on with the next one. Pure helpers; the timers live in Listen.tsx.
 */

import { activeSentenceIndex, DEFAULT_SHADOW_FACTOR } from './listen.ts'
import { LISTEN_XP } from './progress.ts'
import type { TimedSentence } from './types.ts'

type Timed = Pick<TimedSentence, 'start' | 'end'>

/** The pause is this many times the length of the sentence (the default; the learner can change it). */
export const SHADOW_FACTOR = DEFAULT_SHADOW_FACTOR
/** XP of a lesson finished in shadow mode: twice a plain listen. */
export const SHADOW_XP = LISTEN_XP * 2
/** Shortest and longest pause (ms), so a one-word sentence still leaves time to speak. */
export const MIN_PAUSE_MS = 800
export const MAX_PAUSE_MS = 15_000

/** Playback this far before a sentence's end counts as the end (the clock ticks every ~0.1 s). */
const END_SLACK = 0.03
/** Playback this far past the end, or before the start, is a jump by the learner, not the sentence ending. */
const JUMP_AFTER = 0.6
const JUMP_BEFORE = 0.3

/**
 * How long to pause after a sentence (ms). The sentence plays at `rate`, so it takes
 * length / rate seconds on the clock; the learner gets `factor` times that.
 */
export function shadowPauseMs(sentence: Timed, rate: number, factor: number = SHADOW_FACTOR): number {
  const length = sentence.end - sentence.start
  const speed = Number.isFinite(rate) && rate > 0 ? rate : 1
  const times = Number.isFinite(factor) && factor > 0 ? factor : SHADOW_FACTOR
  if (!Number.isFinite(length) || length <= 0) return MIN_PAUSE_MS
  return Math.min(MAX_PAUSE_MS, Math.max(MIN_PAUSE_MS, Math.round(((length / speed) * times) * 1000)))
}

/**
 * Follow the playback. `cur` is the sentence being shadowed (-1 for none yet). Returns the sentence
 * to follow from now on and whether it just ended (time to pause). A jump (the learner tapped
 * another sentence or skipped) re-targets the sentence at `time` without pausing. Pure.
 */
export function shadowStep(sentences: readonly Timed[], cur: number, time: number): { cur: number; ended: boolean } {
  if (!Number.isFinite(time) || sentences.length === 0) return { cur: -1, ended: false }
  const s = cur >= 0 && cur < sentences.length ? sentences[cur] : undefined
  if (!s || time >= s.end + JUMP_AFTER || time < s.start - JUMP_BEFORE) {
    return { cur: activeSentenceIndex(sentences, time), ended: false }
  }
  return { cur, ended: time >= s.end - END_SLACK }
}
