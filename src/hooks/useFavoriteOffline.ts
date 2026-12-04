import { useCallback, useEffect, useState } from 'react'
import { prefetchAudio, type PrefetchResult } from '../lib/offline.ts'

export interface FavoriteOffline {
  /** 'off': switch off, nothing to fetch or no service worker; 'running'; 'done'; 'failed': stopped, needs the network. */
  status: 'off' | 'running' | 'done' | 'failed'
  /** The files that can already be played with no network. */
  cached: ReadonlySet<string>
  retry: () => void
}

const NONE: ReadonlySet<string> = new Set()

/** While Home is open and the switch is on: fetch the audio of the starred folders and lessons in the background, one file at a time. */
export function useFavoriteOffline(enabled: boolean, urls: string[]): FavoriteOffline {
  const key = enabled ? urls.join('\n') : ''
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<{ key: string; cached: ReadonlySet<string>; result: PrefetchResult | null }>({ key: '', cached: NONE, result: null })
  useEffect(() => {
    if (!key) return
    const ctl = new AbortController()
    const seen = new Set<string>()
    void prefetchAudio(
      key.split('\n'),
      (_done, _partial, finished) => {
        if (!finished) return
        seen.add(finished)
        setState({ key, cached: new Set(seen), result: null })
      },
      ctl.signal,
    ).then((result) => {
      if (result !== 'aborted') setState({ key, cached: new Set(seen), result })
    })
    return () => ctl.abort()
  }, [key, attempt])
  const failed = state.key === key && state.result === 'failed'
  useEffect(() => {
    if (!failed) return
    const on = () => setAttempt((n) => n + 1)
    window.addEventListener('online', on)
    return () => window.removeEventListener('online', on)
  }, [failed])
  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  if (!key) return { status: 'off', cached: NONE, retry }
  const mine = state.key === key ? state : { key, cached: NONE, result: null }
  if (mine.result === 'unavailable') return { status: 'off', cached: NONE, retry }
  return { status: mine.result === 'done' ? 'done' : mine.result === 'failed' ? 'failed' : 'running', cached: mine.cached, retry }
}
