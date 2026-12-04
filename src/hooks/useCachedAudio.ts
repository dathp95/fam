import { useEffect, useState } from 'react'
import { browserEnv } from '../lib/offline.ts'

const NONE: ReadonlySet<string> = new Set()
const SEP = '\n'

/** Which of `urls` are already stored on this device (so they play with no network). Looked up again when `refresh` changes. */
export function useCachedAudio(urls: string[], refresh = 0): ReadonlySet<string> {
  const key = urls.join(SEP)
  const [found, setFound] = useState<{ key: string; refresh: number; set: ReadonlySet<string> }>({ key: '', refresh: 0, set: NONE })
  useEffect(() => {
    if (!key) return
    let live = true
    const env = browserEnv()
    void (async () => {
      const set = new Set<string>()
      for (const url of key.split(SEP)) if (await env.isCached(url)) set.add(url)
      if (live) setFound({ key, refresh, set })
    })()
    return () => {
      live = false
    }
  }, [key, refresh])
  return found.key === key ? found.set : NONE
}
