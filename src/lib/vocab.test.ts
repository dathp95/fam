import { describe, expect, it } from 'vitest'
import { formatVocab, parseVocab, parseVocabText } from './vocab.ts'

describe('parseVocab', () => {
  it('accepts word/meaning pairs and tidies spaces', () => {
    expect(parseVocab([{ word: ' good  morning ', meaning: 'chào buổi sáng' }])).toEqual({ ok: true, value: [{ word: 'good morning', meaning: 'chào buổi sáng' }] })
    expect(parseVocab([])).toEqual({ ok: true, value: [] })
  })
  it('rejects bad shapes, empty fields and too long lists', () => {
    expect(parseVocab('x').ok).toBe(false)
    expect(parseVocab([{ word: 'a' }]).ok).toBe(false)
    expect(parseVocab([{ meaning: 'a' }]).ok).toBe(false)
    expect(parseVocab([null]).ok).toBe(false)
    expect(parseVocab([{ word: 'x'.repeat(81), meaning: 'a' }]).ok).toBe(false)
    expect(parseVocab(Array.from({ length: 301 }, () => ({ word: 'a', meaning: 'b' }))).ok).toBe(false)
  })
})

describe('parseVocabText', () => {
  it('reads one word per line with several separators and skips blank lines', () => {
    const r = parseVocabText('hello - xin chào\n\nwell-known | nổi tiếng\r\nbook\tsách\nrun = chạy\nnote – ghi chú')
    expect(r).toEqual({
      ok: true,
      value: [
        { word: 'hello', meaning: 'xin chào' },
        { word: 'well-known', meaning: 'nổi tiếng' },
        { word: 'book', meaning: 'sách' },
        { word: 'run', meaning: 'chạy' },
        { word: 'note', meaning: 'ghi chú' },
      ],
    })
  })
  it('splits at the first separator, so the meaning may contain a dash', () => {
    expect(parseVocabText('a lot - nhiều - rất nhiều')).toEqual({ ok: true, value: [{ word: 'a lot', meaning: 'nhiều - rất nhiều' }] })
  })
  it('names the line that has no separator, and an empty text is an empty list', () => {
    const r = parseVocabText('ok - tốt\nbroken line')
    expect(r.ok).toBe(false)
    expect(!r.ok && r.error).toContain('Dòng 2')
    expect(parseVocabText('  \n ')).toEqual({ ok: true, value: [] })
  })
  it('formatVocab goes back to the same text', () => {
    const items = [{ word: 'hello', meaning: 'xin chào' }]
    expect(parseVocabText(formatVocab(items))).toEqual({ ok: true, value: items })
  })
})
