/** Pure helpers of the listening mode (no React, no DOM except the small prefs storage). */

import { isRepeatMode, type RepeatMode } from './playlist.ts'
import type { TimedSentence } from './types.ts'

/** Seconds as "m:ss" (e.g. 95 -> "1:35"); bad input gives "0:00". */
export function formatDuration(seconds: number): string {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds) : 0
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

type Timed = Pick<TimedSentence, 'start' | 'end'>

/**
 * Index of the sentence to highlight at `time` (seconds): the last sentence that has started.
 * A gap between two sentences keeps the previous one active; after the last sentence the last one
 * stays active; before the first one (or for a bad time) it is -1. Sentences must be sorted by start.
 */
export function activeSentenceIndex(sentences: readonly Timed[], time: number): number {
  if (!Number.isFinite(time)) return -1
  let lo = 0
  let hi = sentences.length - 1
  let found = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (sentences[mid].start <= time) {
      found = mid
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return found
}

/** Pressing "previous" more than this many seconds into a sentence restarts that sentence. */
export const RESTART_AFTER = 1.5

/** Where "previous sentence" goes: the start of the current sentence if it has played a while, else of the one before. */
export function previousSentenceStart(sentences: readonly Timed[], time: number): number {
  if (sentences.length === 0) return 0
  const i = activeSentenceIndex(sentences, time)
  if (i < 0) return 0
  if (time - sentences[i].start > RESTART_AFTER || i === 0) return sentences[i].start
  return sentences[i - 1].start
}

/** Where "next sentence" goes: the start of the following sentence, or null when already at the last one. */
export function nextSentenceStart(sentences: readonly Timed[], time: number): number | null {
  const i = activeSentenceIndex(sentences, time)
  return i + 1 < sentences.length ? sentences[i + 1].start : null
}

/** True once playback has reached the end of the last sentence (or of the audio, if that comes first). */
export function reachedEnd(sentences: readonly Timed[], time: number, duration: number): boolean {
  if (sentences.length === 0 || !Number.isFinite(time)) return false
  const last = sentences[sentences.length - 1].end
  const end = Number.isFinite(duration) && duration > 0 ? Math.min(last, duration) : last
  return time >= end - 0.05
}

/** `time + delta` kept inside [0, duration] (duration 0/unknown: only the lower bound). */
export function clampTime(time: number, duration: number): number {
  const t = Math.max(0, Number.isFinite(time) ? time : 0)
  return Number.isFinite(duration) && duration > 0 ? Math.min(t, duration) : t
}

/** Playback speeds offered in the speed list (fastest first is how the list is shown). */
export const SPEEDS: readonly number[] = [0.25, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.75, 2]

/** How long the shadow pause is, in times the length of the sentence (the "Nói theo" list). */
export const SHADOW_FACTORS: readonly number[] = [1, 1.3, 1.5, 2, 2.5, 3]
export const DEFAULT_SHADOW_FACTOR = 1.3

/** Speed as shown on the speed button: 1 -> "1x", 0.25 -> "0.25x", 1.75 -> "1.75x". */
export const formatRate = (rate: number): string => `${rate}x`

// ---------------------------------------------------------------- sleep timer

/** Minutes offered by the sleep timer (listening stops by itself after that long). */
export const SLEEP_MINUTES: readonly number[] = [5, 10, 15, 30, 45, 60]

/** Milliseconds left until `endsAt` (never negative). */
export const sleepRemaining = (endsAt: number, now: number): number => Math.max(0, endsAt - now)

/** Countdown label for the timer: "9:58". */
export const formatCountdown = (ms: number): string => formatDuration(Math.ceil(Math.max(0, ms) / 1000))

// ---------------------------------------------------------------- preferences (fam.listen.prefs)

export interface ListenPrefs {
  /** Show the English text of each sentence. */
  showText: boolean
  /** Chinese lessons: show the Pinyin under the Hanzi. */
  showPinyin: boolean
  /** Show the translated subtitle (in `subLang`, where a sentence has one). */
  showSub: boolean
  /** Preferred subtitle language (a code like "vi"); used when the lesson has it. */
  subLang: string
  /** Playback speed, one of SPEEDS. */
  rate: number
  /** Shadow mode: the pause after a sentence, in times its length, one of SHADOW_FACTORS. */
  shadowFactor: number
  /** Size of the sentences in the list: an index into TEXT_SIZES (0 = normal). */
  textSize: number
  /** What happens when a lesson ends (see playlist.ts). */
  repeat: RepeatMode
  /** Play a list of lessons in random order. */
  shuffle: boolean
}

/** Scale of the sentence text in the list: normal, large, extra large. */
export const TEXT_SIZES = [1, 1.15, 1.3] as const

export const DEFAULT_LISTEN_PREFS: ListenPrefs = { showText: true, showPinyin: true, showSub: true, subLang: 'vi', rate: 1, shadowFactor: DEFAULT_SHADOW_FACTOR, textSize: 0, repeat: 'off', shuffle: false }

const PREFS_KEY = 'fam.listen.prefs'

/** Sanitise any value into valid prefs: wrong types fall back to the defaults. Never throws. */
export function parseListenPrefs(raw: unknown): ListenPrefs {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ...DEFAULT_LISTEN_PREFS }
  const r = raw as Record<string, unknown>
  const showSub = typeof r.showSub === 'boolean' ? r.showSub : typeof r.showVi === 'boolean' ? r.showVi : DEFAULT_LISTEN_PREFS.showSub // showVi: older name
  return {
    showText: typeof r.showText === 'boolean' ? r.showText : DEFAULT_LISTEN_PREFS.showText,
    showPinyin: typeof r.showPinyin === 'boolean' ? r.showPinyin : DEFAULT_LISTEN_PREFS.showPinyin,
    showSub,
    subLang: typeof r.subLang === 'string' && /^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/.test(r.subLang) ? r.subLang : DEFAULT_LISTEN_PREFS.subLang,
    rate: typeof r.rate === 'number' && SPEEDS.includes(r.rate) ? r.rate : DEFAULT_LISTEN_PREFS.rate,
    shadowFactor: typeof r.shadowFactor === 'number' && SHADOW_FACTORS.includes(r.shadowFactor) ? r.shadowFactor : DEFAULT_LISTEN_PREFS.shadowFactor,
    textSize: typeof r.textSize === 'number' && Number.isInteger(r.textSize) && r.textSize >= 0 && r.textSize < TEXT_SIZES.length ? r.textSize : DEFAULT_LISTEN_PREFS.textSize,
    repeat: isRepeatMode(r.repeat) ? r.repeat : DEFAULT_LISTEN_PREFS.repeat,
    shuffle: typeof r.shuffle === 'boolean' ? r.shuffle : DEFAULT_LISTEN_PREFS.shuffle,
  }
}

export function loadListenPrefs(): ListenPrefs {
  try {
    return parseListenPrefs(JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null'))
  } catch {
    return { ...DEFAULT_LISTEN_PREFS }
  }
}

export function saveListenPrefs(prefs: ListenPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
  } catch {
    /* storage may be full or disabled */
  }
}
