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

describe('starred words', () => {
  it('reads a leading * as a favourite, but not **bold**, and writes it back', () => {
    const r = parseVocabText('* hello - xin chào\n*book\tsách\n**bold** - đậm')
    expect(r).toEqual({
      ok: true,
      value: [
        { word: 'hello', meaning: 'xin chào', star: true },
        { word: 'book', meaning: 'sách', star: true },
        { word: '**bold**', meaning: 'đậm' },
      ],
    })
    if (r.ok) expect(formatVocab(r.value).split('\n')[0]).toBe('* hello - xin chào')
  })
  it('accepts star: true and rejects anything else', () => {
    expect(parseVocab([{ word: 'a', meaning: 'b', star: true }])).toEqual({ ok: true, value: [{ word: 'a', meaning: 'b', star: true }] })
    expect(parseVocab([{ word: 'a', meaning: 'b', star: 'yes' }]).ok).toBe(false)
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

describe('spreadsheet columns: word, pronunciation, meaning, example', () => {
  it('reads the pronunciation at the end of the first cell or in a cell of its own', () => {
    const r = parseVocabText("routine /ruː'tiːn/\tthói quen hằng ngày\tThis is my daily routine.\nwake up\t/weɪk ʌp/\tthức dậy\tI wake up at six.")
    expect(r).toEqual({
      ok: true,
      value: [
        { word: 'routine', ipa: "/ruː'tiːn/", meaning: 'thói quen hằng ngày', example: 'This is my daily routine.' },
        { word: 'wake up', ipa: '/weɪk ʌp/', meaning: 'thức dậy', example: 'I wake up at six.' },
      ],
    })
  })
  it('also splits on two or more spaces, and the example and pronunciation are optional', () => {
    expect(parseVocabText("shower  /'ʃaʊ.ɚ/  tắm vòi sen")).toEqual({ ok: true, value: [{ word: 'shower', ipa: "/'ʃaʊ.ɚ/", meaning: 'tắm vòi sen' }] })
    expect(parseVocabText('brush\tđánh răng')).toEqual({ ok: true, value: [{ word: 'brush', meaning: 'đánh răng' }] })
  })
  it('formatVocab keeps the pronunciation and example (tab columns) and round-trips', () => {
    const items = [
      { word: 'routine', ipa: "/ruː'tiːn/", meaning: 'thói quen', example: 'This is my routine.' },
      { word: 'brush', meaning: 'đánh răng', example: 'I brush my teeth.' },
      { word: 'hello', meaning: 'xin chào' },
    ]
    expect(parseVocabText(formatVocab(items))).toEqual({ ok: true, value: items })
  })
  it('catalog validation limits pronunciation and example', () => {
    expect(parseVocab([{ word: 'a', meaning: 'b', ipa: 'x'.repeat(61) }]).ok).toBe(false)
    expect(parseVocab([{ word: 'a', meaning: 'b', example: 'x'.repeat(301) }]).ok).toBe(false)
    expect(parseVocab([{ word: 'a', meaning: 'b', ipa: '' }]).ok).toBe(false)
    expect(parseVocab([{ word: 'a', meaning: 'b', ipa: '/a/', example: 'An a.' }]).ok).toBe(true)
  })
})
