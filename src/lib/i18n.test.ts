import { describe, expect, it, vi, afterEach } from 'vitest'
import { detectUiLang, loadUiLang, otherUiLang, parseUiLang, saveUiLang, UI_LANG_KEY } from './i18n.ts'
import { MESSAGES } from './messages.ts'

describe('parseUiLang / detectUiLang / otherUiLang', () => {
  it('accepts only the two languages', () => {
    expect(parseUiLang('vi')).toBe('vi')
    expect(parseUiLang('en')).toBe('en')
    for (const bad of ['fr', 'EN', '', null, undefined, 3, {}]) expect(parseUiLang(bad)).toBeNull()
  })
  it('an English device gets English, every other language Vietnamese', () => {
    for (const l of ['en', 'en-US', 'en-GB', 'EN-au', 'en_US']) expect(detectUiLang(l), l).toBe('en')
    for (const l of ['vi', 'vi-VN', 'fr-FR', 'zh-CN', 'enx', '', undefined, null]) expect(detectUiLang(l), String(l)).toBe('vi')
  })
  it('one tap gives the other language', () => {
    expect(otherUiLang('vi')).toBe('en')
    expect(otherUiLang('en')).toBe('vi')
  })
})

describe('loadUiLang / saveUiLang', () => {
  afterEach(() => vi.unstubAllGlobals())
  const stub = (stored: string | null, language: string) => {
    const store = new Map<string, string>()
    if (stored !== null) store.set(UI_LANG_KEY, stored)
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) })
    vi.stubGlobal('navigator', { language })
    return store
  }
  it('the saved choice wins over the device language', () => {
    stub('vi', 'en-US')
    expect(loadUiLang()).toBe('vi')
    stub('en', 'vi-VN')
    expect(loadUiLang()).toBe('en')
  })
  it('without a saved choice the device language decides', () => {
    stub(null, 'en-GB')
    expect(loadUiLang()).toBe('en')
    stub(null, 'vi-VN')
    expect(loadUiLang()).toBe('vi')
    stub('garbage', 'en-US')
    expect(loadUiLang()).toBe('en')
  })
  it('saves the choice', () => {
    const store = stub(null, 'vi-VN')
    saveUiLang('en')
    expect(store.get(UI_LANG_KEY)).toBe('en')
  })
})

/** The same keys, the same kind of value (text or function), in both languages. */
const shape = (v: unknown): unknown => {
  if (typeof v === 'function') return 'fn'
  if (Array.isArray(v)) return `array:${v.length}`
  if (typeof v === 'object' && v !== null) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)]))
  return typeof v
}

describe('messages', () => {
  it('Vietnamese and English have exactly the same shape', () => {
    expect(shape(MESSAGES.en)).toEqual(shape(MESSAGES.vi))
  })
  it('English texts are not left in Vietnamese and vice versa (a few well known ones)', () => {
    expect(MESSAGES.en.tabs.menu).toBe('Folders')
    expect(MESSAGES.vi.tabs.menu).toBe('Thư mục')
    expect(MESSAGES.en.card.sentences(1)).toBe('1 sentence')
    expect(MESSAGES.en.card.sentences(12)).toBe('12 sentences')
    expect(MESSAGES.vi.card.sentences(12)).toBe('12 câu')
  })
  it('every text function gives a non-empty string in both languages', () => {
    const check = (v: unknown, path: string) => {
      if (typeof v === 'string') return expect(v.length, path).toBeGreaterThan(0)
      if (Array.isArray(v)) return v.forEach((x, i) => check(x, `${path}[${i}]`))
      if (typeof v === 'object' && v !== null) return Object.entries(v).forEach(([k, x]) => check(x, `${path}.${k}`))
    }
    for (const lang of ['vi', 'en'] as const) check(MESSAGES[lang], lang)
  })
})
