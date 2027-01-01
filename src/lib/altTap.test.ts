import { describe, expect, it } from 'vitest'
import { createAltTap, createModifierTap } from './altTap.ts'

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

describe('createModifierTap (Shift and Ctrl)', () => {
  it('Shift and Ctrl fire only on their own key, pressed and released alone', () => {
    const s = createModifierTap('Shift')
    s.down({ key: 'Shift', shiftKey: true })
    expect(s.up({ key: 'Control' })).toBe(false)
    expect(s.up({ key: 'Shift' })).toBe(true)
    const c = createModifierTap('Control')
    c.down({ key: 'Control', ctrlKey: true })
    expect(c.up({ key: 'Control' })).toBe(true)
  })
  it('Shift+Enter, Shift+letter and Ctrl+C never fire', () => {
    const s = createModifierTap('Shift')
    s.down({ key: 'Shift', shiftKey: true })
    s.down({ key: 'Enter', shiftKey: true })
    expect(s.up({ key: 'Shift' })).toBe(false)
    const c = createModifierTap('Control')
    c.down({ key: 'Control', ctrlKey: true })
    c.down({ key: 'c', ctrlKey: true })
    expect(c.up({ key: 'Control' })).toBe(false)
  })
  it('Ctrl+Shift does not fire either key', () => {
    const c = createModifierTap('Control')
    c.down({ key: 'Control', ctrlKey: true })
    expect(c.up({ key: 'Control', shiftKey: true })).toBe(false)
    const s = createModifierTap('Shift')
    s.down({ key: 'Shift', shiftKey: true, ctrlKey: true })
    expect(s.up({ key: 'Shift' })).toBe(false)
  })
})
