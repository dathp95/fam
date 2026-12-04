import { useCallback, useEffect, useState } from 'react'
import { fraction, prefetchAudio, type PrefetchResult } from '../lib/offline.ts'

export interface OfflineState {
  /** 'none': nothing to fetch (or no service worker); 'running'; 'done': every file can be played with no network; 'failed': stopped, needs the network. */
  status: 'none' | 'running' | 'done' | 'failed'
  done: number
  total: number
  /** 0..1, how full the circle is. */
  fill: number
  retry: () => void
}

/** Fetches the audio of `urls` in the background (one by one) while the listen screen is open, and reports the progress. */
export function useOfflineAudio(urls: string[]): OfflineState {
  const key = urls.join('\n')
  const [attempt, setAttempt] = useState(0)
  const [progress, setProgress] = useState<{ key: string; done: number; partial: number; result: PrefetchResult | null }>({ key: '', done: 0, partial: 0, result: null })
  useEffect(() => {
    if (!key) return
    const list = key.split('\n')
    const ctl = new AbortController()
    void prefetchAudio(list, (done, partial) => setProgress({ key, done, partial, result: null }), ctl.signal).then((result) => {
      if (result === 'aborted') return
      setProgress((p) => ({ key, done: result === 'done' ? list.length : p.key === key ? p.done : 0, partial: 0, result }))
    })
    return () => ctl.abort()
  }, [key, attempt])
  // Back online after a failure: carry on by itself.
  const failed = progress.key === key && progress.result === 'failed'
  useEffect(() => {
    if (!failed) return
    const on = () => setAttempt((n) => n + 1)
    window.addEventListener('online', on)
    return () => window.removeEventListener('online', on)
  }, [failed])
  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  const total = urls.length
  if (!key) return { status: 'none', done: 0, total: 0, fill: 0, retry }
  const mine = progress.key === key ? progress : { key, done: 0, partial: 0, result: null }
  if (mine.result === 'unavailable') return { status: 'none', done: 0, total, fill: 0, retry }
  const status = mine.result === 'done' ? 'done' : mine.result === 'failed' ? 'failed' : 'running'
  return { status, done: mine.done, total, fill: status === 'done' ? 1 : fraction(mine.done, total, mine.partial), retry }
}
