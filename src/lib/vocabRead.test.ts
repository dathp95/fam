import { describe, expect, it } from 'vitest'
import { parseVocabRead, withVocabRead } from './vocabRead.ts'

describe('vocabRead', () => {
  it('reads unique non-empty strings and nothing else', () => {
    expect([...parseVocabRead('["a","b","a","",5,null]')]).toEqual(['a', 'b'])
    expect(parseVocabRead('{"a":1}').size).toBe(0)
    expect(parseVocabRead('not json').size).toBe(0)
    expect(parseVocabRead(null).size).toBe(0)
  })
  it('adds a lesson without changing the input, and keeps the same set when it is already there', () => {
    const a = new Set(['x'])
    const b = withVocabRead(a, 'y')
    expect([...b]).toEqual(['x', 'y'])
    expect(a.size).toBe(1)
    expect(withVocabRead(b, 'y')).toBe(b)
  })
})
