/** What the "lesson listened to the end" celebration shows. Pure: the component only renders it. */

import { MESSAGES, type Messages } from './messages.ts'
import { effectiveStreak, levelOf, xpIntoLevel, type Progress } from './progress.ts'

export interface Celebration {
  /** Changes for every celebration, so a new one restarts the animation. */
  id: number
  /** XP just earned. */
  xp: number
  /** Level reached when this listen made the learner level up, otherwise null. */
  levelUp: number | null
  /** Streak in days after this listen. */
  streak: number
  /** Whether this listen started a new day on the streak (first activity today). */
  newDay: boolean
  /** How many times this lesson has now been listened to. */
  count: number
  /** XP bar before and after, in percent of the current level (the bar fills to 100 on a level up). */
  fromPct: number
  toPct: number
  /** A short congratulation (in Vietnamese; the screen picks it again in its own language with `congratsTitle`). */
  title: string
  /** The random number (0..1) that picked the cheer, so the same cheer is chosen in every language. */
  pick: number
}

/**
 * The congratulation: special wording for the first listen of a lesson, for a level up and for every
 * fifth listen; otherwise one of a few cheers picked by `pick` (0..1, e.g. Math.random()).
 */
export function congratsTitle(count: number, levelUp: number | null, pick: number, texts: Messages['celebrate'] = MESSAGES.vi.celebrate): string {
  if (levelUp !== null) return texts.levelUp(levelUp)
  if (count === 1) return texts.first
  if (count % 5 === 0) return texts.every5(count)
  return texts.cheers[Math.min(texts.cheers.length - 1, Math.floor(Math.max(0, pick) * texts.cheers.length))]
}

/** Compare the progress before and after a listen. */
export function buildCelebration(
  before: Progress,
  after: Progress,
  lessonId: string,
  id: number,
  pick: number,
  now: Date = new Date(),
): Celebration {
  const xp = after.xp - before.xp
  const levelBefore = levelOf(before.xp)
  const levelAfter = levelOf(after.xp)
  const levelUp = levelAfter > levelBefore ? levelAfter : null
  const count = Object.hasOwn(after.listens, lessonId) ? after.listens[lessonId].count : 1
  return {
    id,
    xp,
    levelUp,
    streak: effectiveStreak(after, now),
    newDay: after.last !== before.last,
    count,
    fromPct: xpIntoLevel(before.xp),
    toPct: levelUp !== null ? 100 : xpIntoLevel(after.xp),
    title: congratsTitle(count, levelUp, pick),
    pick,
  }
}
