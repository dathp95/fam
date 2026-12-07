import { describe, expect, it } from 'vitest'
import { createAltTap } from './altTap.ts'

describe('createAltTap', () => {
  it('fires when Alt is pressed and released on its own', () => {
    const t = createAltTap()
    t.down({ key: 'Alt' })
    expect(t.up({ key: 'Alt' })).toBe(true)
  })
  it('does not fire for Alt with another key (Alt+Tab, Alt+R)', () => {
    const t = createAltTap()
    t.down({ key: 'Alt' })
    t.down({ key: 'Tab' })
    expect(t.up({ key: 'Alt' })).toBe(false)
  })
  it('does not fire after a click or when the release has no matching press', () => {
    const t = createAltTap()
    t.down({ key: 'Alt' })
    t.cancel()
    expect(t.up({ key: 'Alt' })).toBe(false)
    expect(t.up({ key: 'Alt' })).toBe(false)
  })
  it('holding Alt (key repeat) still fires once on release, and other keys never fire', () => {
    const t = createAltTap()
    t.down({ key: 'Alt' })
    t.down({ key: 'Alt', repeat: true })
    expect(t.up({ key: 'Alt' })).toBe(true)
    expect(t.up({ key: 'r' })).toBe(false)
  })
  it('ignores a release made with another modifier held', () => {
    const t = createAltTap()
    t.down({ key: 'Alt' })
    expect(t.up({ key: 'Alt', shiftKey: true })).toBe(false)
  })
})
