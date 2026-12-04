/** Fetching a list of lesson audio files ahead of time, so they can be played with no network (the service worker keeps what is fetched). */

export interface PrefetchEnv {
  fetch: typeof fetch
  /** True when the audio is already stored for offline use. */
  isCached: (url: string) => Promise<boolean>
  /** The service worker that stores the audio must be in control of the page. */
  hasWorker: () => boolean
}

export const browserEnv = (): PrefetchEnv => ({
  fetch: (input, init) => fetch(input, init),
  isCached: async (url) => typeof caches !== 'undefined' && (await caches.match(url)) !== undefined,
  hasWorker: () => typeof navigator !== 'undefined' && 'serviceWorker' in navigator && navigator.serviceWorker.controller !== null,
})

export type PrefetchResult = 'done' | 'failed' | 'unavailable' | 'aborted'

/** How full the circle is: finished files plus the part of the file being fetched (0..1 of it). */
export function fraction(done: number, total: number, partial = 0): number {
  if (total <= 0) return 0
  return Math.min(1, Math.max(0, (done + Math.min(1, Math.max(0, partial))) / total))
}

/**
 * Fetches `urls` one after another (those already stored are skipped) and reports progress as `(finished files, 0..1 of the current one, the file that just finished)`.
 * A network error stops it with 'failed'; a file that does not exist is skipped but also makes the result 'failed'.
 */
export async function prefetchAudio(
  urls: string[],
  onProgress: (done: number, partial: number, finished?: string) => void,
  signal: AbortSignal,
  env: PrefetchEnv = browserEnv(),
): Promise<PrefetchResult> {
  if (!env.hasWorker()) return 'unavailable'
  let done = 0
  let missing = false
  onProgress(0, 0)
  for (const url of urls) {
    if (signal.aborted) return 'aborted'
    if (await env.isCached(url)) {
      done++
      onProgress(done, 0, url)
      continue
    }
    try {
      const res = await env.fetch(url, { signal })
      if (!res.ok) {
        missing = true
        continue
      }
      const size = Number(res.headers.get('content-length')) || 0
      const reader = res.body?.getReader()
      if (reader) {
        let loaded = 0
        for (;;) {
          const chunk = await reader.read()
          if (chunk.done) break
          loaded += chunk.value.byteLength
          if (size > 0) onProgress(done, loaded / size)
        }
      } else {
        await res.arrayBuffer()
      }
      // The worker stores the file as it passes through; give it a moment to finish.
      let stored = await env.isCached(url)
      for (let i = 0; i < 10 && !stored; i++) {
        await new Promise((r) => setTimeout(r, 100))
        stored = await env.isCached(url)
      }
      if (!stored) return 'unavailable'
      done++
      onProgress(done, 0, url)
    } catch {
      return signal.aborted ? 'aborted' : 'failed'
    }
  }
  return missing ? 'failed' : 'done'
}
