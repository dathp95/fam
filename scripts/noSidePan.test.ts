import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Source-text guard (no DOM in Vitest): iPhone dragged the page sideways and showed the green theme colour behind it.
describe('the page never pans sideways', () => {
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')
  const rule = css.split('\n').find((l) => l.startsWith('html, body { overflow-x')) ?? ''
  it('clips horizontal overflow, blocks horizontal overscroll and only allows vertical pan and pinch zoom', () => {
    expect(rule).toContain('overflow-x: clip')
    expect(rule).toContain('overscroll-behavior-x: none')
    expect(rule).toContain('touch-action: pan-y pinch-zoom')
  })
})
