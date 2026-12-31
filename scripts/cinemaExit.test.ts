import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

/**
 * Guard for a bug that made cinema mode impossible to leave: the close button sat at the end of the top row and a
 * row of too many buttons pushed it off a narrow phone. These are checks on the source (the project has no DOM test
 * environment): they fail if the way out is removed or the button goes back to depending on the room in the row.
 */
// Read from disk: in Vitest a CSS import is empty, and the app tsconfig has no Node types (this folder has).
const read = (file: string) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf-8')
const listenSource = read('components/Listen.tsx')
const css = read('index.css')

describe('cinema mode can always be left', () => {
  const cinema = listenSource.slice(listenSource.indexOf('{cinema && ('))

  it('has a close button that leaves cinema mode, inside the top row', () => {
    const top = cinema.slice(cinema.indexOf('className={`cinema-top'))
    const exit = top.indexOf('className="cinema-exit"')
    expect(exit).toBeGreaterThan(-1)
    expect(top.slice(exit, exit + 200)).toContain('onClick={leaveCinema}')
  })

  it('pins the close button to the corner, so the other buttons cannot push it out', () => {
    expect(css).toMatch(/\.cinema-top \.cinema-exit \{[^}]*position: absolute;[^}]*right: 0;/)
    expect(css).toMatch(/\.cinema-top \{[^}]*flex-wrap: wrap;/)
  })

  it('has a second way out: a double tap on the text area', () => {
    const screen = cinema.slice(0, cinema.indexOf('className={`cinema-top'))
    expect(screen).toContain('onPointerDown')
    expect(screen).toContain('leaveCinema()')
  })

  it('does not put a text size button back in the cinema row (it did not fit on a narrow phone)', () => {
    const top = cinema.slice(cinema.indexOf('className={`cinema-top'), cinema.indexOf('className="cinema-exit"'))
    expect(top).not.toContain('textSize')
  })
})
