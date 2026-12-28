import { useCallback, useEffect, useRef, useState } from 'react'
import { isVideoUrl } from '../lib/media.ts'
import type { PlaybackSource } from '../lib/types.ts'

/**
 * Plays [start, end) ranges of an audio/video source through a detached media element.
 * A Blob is played through a temporary object URL; a string is used directly as `src`
 * (the caller resolves BASE_URL) and nothing is created or revoked.
 */
export function useSegmentPlayer(source: PlaybackSource) {
  const elRef = useRef<HTMLMediaElement | null>(null)
  /** A range is playing now (the screen shows a "playing" icon). */
  const [playing, setPlaying] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  /** Cancels a pending "wait for metadata" listener, if any. */
  const cancelPending = useRef<(() => void) | null>(null)

  const clearPending = useCallback(() => {
    cancelPending.current?.()
    cancelPending.current = null
  }, [])

  useEffect(() => {
    if (!source) return
    const isBlob = typeof source !== 'string'
    const url = isBlob ? URL.createObjectURL(source) : source
    const isVideo = isBlob ? source.type.startsWith('video') : isVideoUrl(source)
    const el = document.createElement(isVideo ? 'video' : 'audio')
    el.preload = 'auto'
    if (el instanceof HTMLVideoElement) el.playsInline = true
    el.src = url
    elRef.current = el
    return () => {
      clearPending()
      window.clearInterval(timer.current)
      setPlaying(false)
      el.pause()
      el.removeAttribute('src')
      el.load()
      if (isBlob) URL.revokeObjectURL(url)
      elRef.current = null
    }
  }, [source, clearPending])

  const stop = useCallback(() => {
    clearPending()
    window.clearInterval(timer.current)
    elRef.current?.pause()
    setPlaying(false)
  }, [clearPending])

  const play = useCallback(
    (start: number, end: number, rate = 1) => {
      const el = elRef.current
      if (!el || end <= start) return
      clearPending()
      window.clearInterval(timer.current)

      const run = (retry = true) => {
        el.currentTime = start
        el.playbackRate = rate
        setPlaying(true)
        el.play().catch((e: unknown) => {
          // After a long pause the browser may have dropped the file (the connection went away): load it again once.
          if (retry && !(e instanceof DOMException && e.name === 'AbortError')) {
            waitThen(() => run(false), true)
          } else {
            setPlaying(false)
          }
        })
        window.clearInterval(timer.current)
        timer.current = window.setInterval(() => {
          if (el.currentTime >= end || el.ended) {
            el.pause()
            window.clearInterval(timer.current)
            setPlaying(false)
          }
        }, 60)
      }

      /** Run `go` once the metadata is there; `reload` asks the browser to fetch the file again first. */
      const waitThen = (go: () => void, reload: boolean) => {
        clearPending()
        if (reload) el.load()
        if (!reload && el.readyState >= HTMLMediaElement.HAVE_METADATA) {
          go()
          return
        }
        const off = () => {
          el.removeEventListener('loadedmetadata', onReady)
          el.removeEventListener('error', onFail)
        }
        const onReady = () => {
          off()
          cancelPending.current = null
          go()
        }
        const onFail = () => {
          off()
          cancelPending.current = null
          setPlaying(false)
        }
        el.addEventListener('loadedmetadata', onReady)
        el.addEventListener('error', onFail)
        cancelPending.current = off
      }

      // A file that failed or was dropped never fires loadedmetadata by itself: ask for it again.
      const dropped = el.error !== null || (el.readyState < HTMLMediaElement.HAVE_METADATA && el.networkState !== HTMLMediaElement.NETWORK_LOADING)
      waitThen(run.bind(null, true), dropped)
    },
    [clearPending],
  )

  return { play, stop, playing }
}
