/**
 * Keyboard shortcut for "Nghe lại" on a computer: tapping the Alt key on its own (pressed and let go with no other key,
 * click or modifier in between). Alt+Tab, Alt+← and the like therefore never replay the sentence.
 */

export const SHORTCUT_LABEL = 'Alt'

type KeyLike = { key: string; repeat?: boolean; ctrlKey?: boolean; shiftKey?: boolean; metaKey?: boolean }

export function createAltTap() {
  let armed = false
  return {
    /** Any key press: Alt arms the tap, every other key cancels it. */
    down(e: KeyLike): void {
      if (e.key === 'Alt') {
        if (!e.repeat) armed = true
      } else {
        armed = false
      }
    },
    /** True when this release of Alt completes a tap. */
    up(e: KeyLike): boolean {
      if (e.key !== 'Alt') return false
      const hit = armed && !e.ctrlKey && !e.shiftKey && !e.metaKey
      armed = false
      return hit
    },
    /** A click, a touch or the window losing focus: Alt was used for something else. */
    cancel(): void {
      armed = false
    },
  }
}
