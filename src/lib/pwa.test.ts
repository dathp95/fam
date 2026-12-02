import { describe, expect, it } from 'vitest'
import { entryScript } from './pwa.ts'

describe('entryScript', () => {
  it('finds the hashed entry script in a page and in a script address', () => {
    expect(entryScript('<script type="module" src="/assets/index-CS9uYVCz.js"></script>')).toBe('assets/index-CS9uYVCz.js')
    expect(entryScript('https://fam.fam-lib.workers.dev/assets/index-a_B-9.js')).toBe('assets/index-a_B-9.js')
  })
  it('two builds differ, the same build does not', () => {
    const a = '<script src="/assets/index-AAAA1111.js">'
    const b = '<script src="/assets/index-BBBB2222.js">'
    expect(entryScript(a)).not.toBe(entryScript(b))
    expect(entryScript(a)).toBe(entryScript(a))
  })
  it('is null when there is no entry script (dev server, other pages)', () => {
    expect(entryScript('<script src="/src/main.tsx">')).toBeNull()
    expect(entryScript('')).toBeNull()
    expect(entryScript('assets/vendor-xyz.js')).toBeNull()
  })
})
