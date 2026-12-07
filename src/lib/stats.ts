/** Numbers for the Thống kê section of the Thành tích tab, worked out from the saved progress. Pure. */

import { dayString, effectiveStreak, levelOf, SKILL, type Progress } from './progress.ts'

export interface Stats {
  xp: number
  level: number
  streak: number
  /** Days with any activity, in all and in the last 7 / 30 days (today included). */
  activeDays: number
  last7: number
  last30: number
  /** Sentences answered while typing. */
  sentences: number
  /** Lessons heard to the end at least once, and every full listen added up. */
  lessonsHeard: number
  listens: number
  /** Lessons whose vocabulary was read to the end. */
  vocabRead: number
  /** Lessons passed by typing, the finished attempts and the mean of the best scores (0 when none). */
  lessonsWritten: number
  attempts: number
  averageBest: number
}

/** Counted by calendar day, so a change of daylight saving never shifts a day. */
function daysAgo(now: Date, n: number): string {
  return dayString(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n))
}

export function computeStats(p: Progress, vocabRead: ReadonlySet<string>, now: Date = new Date()): Stats {
  const from7 = daysAgo(now, 6)
  const from30 = daysAgo(now, 29)
  const listens = Object.values(p.listens).filter((l) => l.count > 0)
  const best = Object.values(p.lessonsDone).map((d) => d.best)
  return {
    xp: p.xp,
    level: levelOf(p.xp),
    streak: effectiveStreak(p, now),
    activeDays: p.days.length,
    last7: p.days.filter((d) => d >= from7).length,
    last30: p.days.filter((d) => d >= from30).length,
    sentences: p.sentences,
    lessonsHeard: listens.length,
    listens: listens.reduce((n, l) => n + l.count, 0),
    vocabRead: vocabRead.size,
    lessonsWritten: best.length,
    attempts: Object.values(p.history).reduce((n, h) => n + h.length, 0),
    averageBest: best.length === 0 ? 0 : Math.round(best.reduce((a, b) => a + b, 0) / best.length),
  }
}

export interface DayCell {
  day: string
  active: boolean
  /** How many of the three skills (listen, write, vocabulary) were practised; null for an active day from before skills were recorded. */
  skills: number | null
}

/**
 * A made-up month showing every state in turn (no study, 1, 2, 3 skills, studied but not recorded), to check the
 * colours and the legend by eye. The Thống kê section shows it instead of the real days when the address has `?demo=days`.
 */
export function sampleDays(n: number): DayCell[] {
  const states: (number | null)[] = [0, 1, 2, 3, null]
  return Array.from({ length: n }, (_, i) => {
    const skills = states[i % states.length]
    return { day: `demo-${i + 1}`, active: skills !== 0, skills }
  })
}

/** The last `n` days, oldest first and today last, each with how many skills were practised that day. */
export function recentDays(p: Pick<Progress, 'days'> & Partial<Pick<Progress, 'skills'>>, n: number, now: Date = new Date()): DayCell[] {
  const active = new Set(p.days)
  return Array.from({ length: n }, (_, i) => {
    const day = daysAgo(now, n - 1 - i)
    const bits = p.skills?.[day] ?? 0
    const count = [SKILL.listen, SKILL.write, SKILL.vocab].filter((b) => bits & b).length
    const isActive = active.has(day) || bits > 0
    return { day, active: isActive, skills: bits > 0 ? count : isActive ? null : 0 }
  })
}
