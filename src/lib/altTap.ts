/**
 * Keyboard shortcut for "Nghe lại" on a computer: tapping the Alt key on its own (pressed and let go with no other key,
 * click or modifier in between). Alt+Tab, Alt+← and the like therefore never replay the sentence.
 */

export const SHORTCUT_LABEL = 'Alt'

type KeyLike = { key: string; repeat?: boolean; ctrlKey?: boolean; shiftKey?: boolean; metaKey?: boolean }

type TapKey = 'Alt' | 'Shift' | 'Control'

/** A tap of one modifier key on its own: pressed and let go with no other key, click or modifier in between. */
export function createModifierTap(tapKey: TapKey) {
  let armed = false
  const others = (e: KeyLike): boolean =>
    (tapKey !== 'Control' && !!e.ctrlKey) || (tapKey !== 'Shift' && !!e.shiftKey) || !!e.metaKey
  return {
    /** Any key press: the tapped key arms the tap, every other key cancels it. */
    down(e: KeyLike): void {
      if (e.key === tapKey) {
        if (!e.repeat) armed = !others(e)
      } else {
        armed = false
      }
    },
    /** True when this release completes a tap. */
    up(e: KeyLike): boolean {
      if (e.key !== tapKey) return false
      const hit = armed && !others(e)
      armed = false
      return hit
    },
    /** A click, a touch or the window losing focus: the key was used for something else. */
    cancel(): void {
      armed = false
    },
  }
}

export const createAltTap = () => createModifierTap('Alt')
