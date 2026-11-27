import { describe, expect, it } from 'vitest'
import { formatDuration } from './listen.ts'

describe('formatDuration', () => {
  it('formats seconds as m:ss', () => {
    expect(formatDuration(0)).toBe('0:00')
    expect(formatDuration(9)).toBe('0:09')
    expect(formatDuration(95)).toBe('1:35')
    expect(formatDuration(600)).toBe('10:00')
  })
  it('rounds and survives bad input', () => {
    expect(formatDuration(59.6)).toBe('1:00')
    expect(formatDuration(Number.NaN)).toBe('0:00')
    expect(formatDuration(-5)).toBe('0:00')
  })
})
