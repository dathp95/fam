/** speechSynthesis helpers (used by lessons that have no audio file). */

export const ttsSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window

/** Read `text` aloud at `rate` times the normal pace (1 = normal); `onEnd` runs when it finished, was cut off or failed. */
export function speak(text: string, locale: string, rate: number, onEnd?: () => void): boolean {
  if (!ttsSupported()) return false
  try {
    speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = locale
    u.rate = 0.95 * rate
    if (onEnd) {
      u.onend = onEnd
      u.onerror = onEnd
    }
    speechSynthesis.speak(u)
    return true
  } catch {
    return false
  }
}

export function stopSpeaking(): void {
  if (!ttsSupported()) return
  try {
    speechSynthesis.cancel()
  } catch {
    /* ignore */
  }
}
