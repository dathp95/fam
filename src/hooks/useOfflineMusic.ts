import { useEffect } from 'react'
import { assetUrl } from '../lib/catalog.ts'
import { parseMusic } from '../lib/music.ts'
import { prefetchAudio } from '../lib/offline.ts'

/**
 * Once the lessons of a download are stored (`ready`), fetch the background music too (all the tracks, about 9 MB),
 * so the music button also works with no network. The service worker keeps the list and the files.
 */
export function useOfflineMusic(ready: boolean): void {
  useEffect(() => {
    if (!ready) return
    const ctl = new AbortController()
    void (async () => {
      try {
        const res = await fetch(assetUrl('music/index.json'), { signal: ctl.signal })
        if (!res.ok) return
        const urls = parseMusic(await res.json()).map((t) => assetUrl(`music/${t.file}`))
        await prefetchAudio(urls, () => {}, ctl.signal)
      } catch {
        /* offline or aborted: the next download tries again */
      }
    })()
    return () => ctl.abort()
  }, [ready])
}
