/** speechSynthesis helpers (used by TTS lessons such as the picture bonus lesson). */

export const ttsSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window

/** Read `text` aloud; `onEnd` runs when it finished, was cut off or failed. */
export function speak(text: string, locale: string, slow: boolean, onEnd?: () => void): boolean {
  if (!ttsSupported()) return false
  try {
    speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = locale
    u.rate = slow ? 0.65 : 0.95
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
