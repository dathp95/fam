import { describe, expect, it } from 'vitest'
import { monthGrid, monthsBetween, monthTitle, weekDays, WEEKDAYS } from './streak.ts'

const now = new Date(2026, 10, 28, 12) // Saturday 28 November 2026

describe('monthGrid', () => {
  const grid = monthGrid(2026, 10, ['2026-11-01', '2026-11-27', '2026-11-28', '2026-10-31'], now)

  it('has rows of 7 cells starting on a Monday', () => {
    expect(grid.every((row) => row.length === 7)).toBe(true)
    expect(WEEKDAYS[0]).toBe('T2')
    // 1 Nov 2026 is a Sunday: the first row is Mon 26 Oct ... Sun 1 Nov
    expect(grid[0].map((c) => c.date)).toEqual(['2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01'])
    expect(grid).toHaveLength(6) // Sunday the 1st needs six rows
    expect(grid.at(-1)?.[0].date).toBe('2026-11-30') // last row: Mon 30 Nov ... Sun 6 Dec
    expect(grid.at(-1)?.at(-1)?.date).toBe('2026-12-06')
  })

  it('marks the cells of the month, active days, today and the future', () => {
    const flat = grid.flat()
    const get = (d: string) => flat.find((c) => c.date === d)!
    expect(get('2026-11-01')).toMatchObject({ inMonth: true, active: true, day: 1, future: false })
    expect(get('2026-10-31')).toMatchObject({ inMonth: false, active: true })
    expect(get('2026-11-28')).toMatchObject({ isToday: true, active: true, future: false })
    expect(get('2026-11-29')).toMatchObject({ isToday: false, future: true, active: false })
    expect(flat.filter((c) => c.isToday)).toHaveLength(1)
    expect(flat.filter((c) => c.inMonth)).toHaveLength(30)
  })

  it('covers 6 weeks when the month needs them, and 4 for a short February', () => {
    expect(monthGrid(2026, 7, [], now)).toHaveLength(6) // August 2026: Saturday the 1st, 31 days
    expect(monthGrid(2027, 1, [], now)).toHaveLength(4) // February 2027: Monday the 1st, 28 days
  })
})

describe('weekDays', () => {
  it('lists Monday to Sunday of the current week', () => {
    const days = weekDays(['2026-11-24', '2026-11-27'], now)
    expect(days.map((d) => d.date)).toEqual(['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29'])
    expect(days.filter((d) => d.active).map((d) => d.date)).toEqual(['2026-11-24', '2026-11-27'])
    expect(days[5].isToday).toBe(true)
    expect(days[6].future).toBe(true)
  })

  it('works when the week crosses a month or year boundary', () => {
    const jan1 = new Date(2027, 0, 1, 9) // a Friday
    const days = weekDays([], jan1)
    expect(days[0].date).toBe('2026-12-28')
    expect(days[4].date).toBe('2027-01-01')
    expect(days[4].isToday).toBe(true)
  })
})

describe('monthsBetween / monthTitle', () => {
  it('lists the months in order, across a year change', () => {
    expect(monthsBetween(new Date(2026, 10, 5), new Date(2027, 1, 1))).toEqual([
      { year: 2026, month: 10 },
      { year: 2026, month: 11 },
      { year: 2027, month: 0 },
      { year: 2027, month: 1 },
    ])
    expect(monthsBetween(new Date(2026, 10, 5), new Date(2026, 10, 30))).toHaveLength(1)
    expect(monthsBetween(new Date(2027, 0, 1), new Date(2026, 0, 1))).toEqual([])
  })
  it('titles a month in Vietnamese', () => {
    expect(monthTitle(2026, 10)).toBe('Tháng 11/2026')
  })
})
