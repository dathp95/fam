/** Pure helpers of the streak calendar (weeks start on Monday, as in Vietnam). */

import { dayString } from './progress.ts'

export interface DayCell {
  /** YYYY-MM-DD (local). */
  date: string
  /** Day of the month, 1-31. */
  day: number
  /** Belongs to the month being shown (the cells around it only fill the weeks). */
  inMonth: boolean
  /** Something was listened to that day. */
  active: boolean
  isToday: boolean
  /** After today. */
  future: boolean
}

const cell = (date: Date, active: ReadonlySet<string>, today: string, inMonth: boolean): DayCell => {
  const key = dayString(date)
  return { date: key, day: date.getDate(), inMonth, active: active.has(key), isToday: key === today, future: key > today }
}

/** Short names of the weekdays, Monday first. */
export const WEEKDAYS: readonly string[] = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

/** Index 0-6 of a date's weekday with Monday = 0. */
const mondayIndex = (d: Date): number => (d.getDay() + 6) % 7

/**
 * The weeks of a month as rows of 7 cells (Monday first), padded with days of the neighbouring months.
 * `month` is 0-11.
 */
export function monthGrid(year: number, month: number, activeDays: Iterable<string>, now: Date = new Date()): DayCell[][] {
  const active = new Set(activeDays)
  const today = dayString(now)
  const first = new Date(year, month, 1)
  const start = new Date(year, month, 1 - mondayIndex(first))
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const weeks = Math.ceil((mondayIndex(first) + daysInMonth) / 7)
  const rows: DayCell[][] = []
  for (let w = 0; w < weeks; w++) {
    const row: DayCell[] = []
    for (let i = 0; i < 7; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + i)
      row.push(cell(d, active, today, d.getMonth() === month && d.getFullYear() === year))
    }
    rows.push(row)
  }
  return rows
}

/** The 7 days of the week that contains `now`, Monday first. */
export function weekDays(activeDays: Iterable<string>, now: Date = new Date()): DayCell[] {
  const active = new Set(activeDays)
  const today = dayString(now)
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - mondayIndex(now))
  return Array.from({ length: 7 }, (_, i) => cell(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i), active, today, true))
}

/** Months (year, 0-11) between `from` and `to` inclusive, oldest first. */
export function monthsBetween(from: Date, to: Date): { year: number; month: number }[] {
  const out: { year: number; month: number }[] = []
  let y = from.getFullYear()
  let m = from.getMonth()
  while (y < to.getFullYear() || (y === to.getFullYear() && m <= to.getMonth())) {
    out.push({ year: y, month: m })
    if (++m > 11) {
      m = 0
      y++
    }
  }
  return out
}

/** "Tháng 11/2026". */
export const monthTitle = (year: number, month: number): string => `Tháng ${month + 1}/${year}`
