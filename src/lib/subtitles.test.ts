import { describe, expect, it } from 'vitest'
import { mergeSentences } from './segment.ts'
import {
  applySubtitleLines,
  availableSubLangs,
  countSubs,
  mergeSubs,
  parseSubs,
  subLabel,
  subShort,
  subText,
  withSub,
} from './subtitles.ts'
import type { TimedSentence } from './types.ts'

const s = (id: string, subs?: Record<string, string>): TimedSentence => ({ id, text: `Text ${id}`, start: 0, end: 1, ...(subs && { subs }) })

describe('parseSubs', () => {
  it('keeps valid codes with text, trimmed, and drops the rest', () => {
    expect(parseSubs({ vi: ' Xin chào ', zh: '你好', 'pt-br': 'Olá', Bad: 'x', 'x y': 'x', fr: '', ja: '  ', de: 3 })).toEqual({
      vi: 'Xin chào',
      zh: '你好',
      'pt-br': 'Olá',
    })
  })
  it('is undefined when nothing is left, for non-objects and arrays', () => {
    expect(parseSubs(undefined)).toBeUndefined()
    expect(parseSubs('x')).toBeUndefined()
    expect(parseSubs(['a'])).toBeUndefined()
    expect(parseSubs({ vi: '' })).toBeUndefined()
  })
  it('uses the older vi field only when subs has no vi', () => {
    expect(parseSubs(undefined, 'Cũ')).toEqual({ vi: 'Cũ' })
    expect(parseSubs({ vi: 'Mới', zh: '好' }, 'Cũ')).toEqual({ vi: 'Mới', zh: '好' })
    expect(parseSubs({ zh: '好' }, 'Cũ')).toEqual({ zh: '好', vi: 'Cũ' })
    expect(parseSubs(undefined, 7)).toBeUndefined()
  })
  it('ignores __proto__ as a code', () => {
    const subs = parseSubs(JSON.parse('{"__proto__": "x", "vi": "y"}'))
    expect(subs).toEqual({ vi: 'y' })
  })
})

describe('availableSubLangs / subLabel / subText / countSubs', () => {
  const list = [s('a', { zh: '1', vi: '1' }), s('b', { vi: '2', xx: '2' }), s('c')]
  it('lists the languages present: known ones in registry order, unknown ones A-Z after', () => {
    expect(availableSubLangs(list)).toEqual(['vi', 'zh', 'xx'])
    expect(availableSubLangs([s('a')])).toEqual([])
  })
  it('names languages and falls back to the upper-case code', () => {
    expect(subLabel('vi')).toBe('Tiếng Việt')
    expect(subLabel('zh')).toBe('中文')
    expect(subLabel('xx')).toBe('XX')
  })
  it('tags languages with two letters: VN, CH…, and the upper-case code when unknown', () => {
    expect(subShort('vi')).toBe('VN')
    expect(subShort('zh')).toBe('CH')
    expect(subShort('fr')).toBe('FR')
    expect(subShort('xx')).toBe('XX')
  })
  it('reads one sentence subtitle and counts per language', () => {
    expect(subText(list[0], 'vi')).toBe('1')
    expect(subText(list[2], 'vi')).toBeUndefined()
    expect(subText(list[0], null)).toBeUndefined()
    expect(countSubs(list, 'vi')).toBe(2)
    expect(countSubs(list, 'zh')).toBe(1)
  })
})

describe('withSub', () => {
  it('sets a language without touching the others or the input', () => {
    const a = s('a', { vi: 'x' })
    const b = withSub(a, 'zh', '你好')
    expect(b.subs).toEqual({ vi: 'x', zh: '你好' })
    expect(a.subs).toEqual({ vi: 'x' })
  })
  it('removes a language when blank, and subs when it becomes empty', () => {
    const b = withSub(s('a', { vi: 'x', zh: 'y' }), 'zh', '  ')
    expect(b.subs).toEqual({ vi: 'x' })
    expect(withSub(b, 'vi', '')).not.toHaveProperty('subs')
  })
})

describe('mergeSubs / mergeSentences', () => {
  it('joins texts per language with a space', () => {
    expect(mergeSubs({ vi: 'A', zh: 'B' }, { vi: 'C' })).toEqual({ vi: 'A C', zh: 'B' })
    expect(mergeSubs(undefined, undefined)).toBeUndefined()
  })
  it('mergeSentences carries the merged subtitles', () => {
    const m = mergeSentences(s('a', { vi: 'Một' }), s('b', { vi: 'Hai' }))
    expect(m.subs).toEqual({ vi: 'Một Hai' })
    expect(mergeSentences(s('a'), s('b'))).not.toHaveProperty('subs')
  })
})

describe('applySubtitleLines', () => {
  const list = [s('a'), s('b', { zh: 'keep' }), s('c')]
  it('fills one line per sentence, ignoring blank lines and CRLF', () => {
    const r = applySubtitleLines(list, 'vi', 'Một\r\n\r\n  Hai  \nBa\n')
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.sentences.map((x) => x.subs?.vi)).toEqual(['Một', 'Hai', 'Ba'])
      expect(r.sentences[1].subs?.zh).toBe('keep') // other languages are kept
    }
  })
  it('refuses a different number of lines and says how many', () => {
    expect(applySubtitleLines(list, 'vi', 'Một\nHai')).toEqual({ ok: false, lines: 2, expected: 3 })
    expect(applySubtitleLines(list, 'vi', '')).toEqual({ ok: false, lines: 0, expected: 3 })
  })
})
