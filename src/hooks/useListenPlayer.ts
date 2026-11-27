import { useCallback, useEffect, useRef, useState } from 'react'
import { clampTime } from '../lib/listen.ts'
import { isVideoUrl } from '../lib/media.ts'
import type { PlaybackSource } from '../lib/types.ts'

interface Options {
  /** Playback speed. */
  rate: number
  /** Where to start (seconds), e.g. the place the learner stopped last time. */
  startAt: number
  /** Called now and then while playing, on pause, when the tab is hidden and when the player closes. */
  onSave: (seconds: number) => void
}

const SAVE_EVERY_MS = 5000
/** The shown time only changes when it moved at least this much: smooth enough, few renders. */
const TIME_STEP = 0.1

/**
 * Plays a WHOLE lesson through one media element (not segment slices). A Blob source is played through
 * an object URL created and revoked with the element. `time` follows the element: timeupdate while
 * paused, requestAnimationFrame only while playing.
 */
export function useListenPlayer(source: PlaybackSource, { rate, startAt, onSave }: Options) {
  const elRef = useRef<HTMLMediaElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(startAt)
  const [duration, setDuration] = useState(0)
  const [failed, setFailed] = useState(false)
  /** Bumped by retry() to rebuild the element. */
  const [attempt, setAttempt] = useState(0)

  const rateRef = useRef(rate)
  const startRef = useRef(startAt)
  const saveRef = useRef(onSave)
  const pendingSeek = useRef<number | null>(null)
  const played = useRef(false)

  useEffect(() => {
    rateRef.current = rate
    saveRef.current = onSave
    const el = elRef.current
    if (el) el.playbackRate = rate
  }, [rate, onSave])

  useEffect(() => {
    if (!source) return
    const isBlob = typeof source !== 'string'
    const url = isBlob ? URL.createObjectURL(source) : source
    const isVideo = isBlob ? source.type.startsWith('video') : isVideoUrl(source)
    const el = document.createElement(isVideo ? 'video' : 'audio')
    el.preload = 'auto'
    if (el instanceof HTMLVideoElement) el.playsInline = true
    el.playbackRate = rateRef.current
    elRef.current = el
    played.current = false

    let raf = 0
    let shown = -1
    const show = (t: number) => {
      if (Math.abs(t - shown) >= TIME_STEP || shown < 0) {
        shown = t
        setTime(t)
      }
    }
    const tick = () => {
      show(el.currentTime)
      raf = requestAnimationFrame(tick)
    }
    const stopTick = () => {
      cancelAnimationFrame(raf)
      raf = 0
    }
    const save = () => {
      if (played.current) saveRef.current(el.currentTime)
    }
    const timer = window.setInterval(() => {
      if (!el.paused) save()
    }, SAVE_EVERY_MS)

    const onMeta = () => {
      setDuration(Number.isFinite(el.duration) ? el.duration : 0)
      el.playbackRate = rateRef.current
      const target = pendingSeek.current ?? startRef.current
      pendingSeek.current = null
      if (target > 0) {
        el.currentTime = clampTime(target, el.duration)
        show(el.currentTime)
      }
    }
    const onPlay = () => {
      played.current = true
      setPlaying(true)
      setFailed(false)
      if (!raf) raf = requestAnimationFrame(tick)
    }
    const onPause = () => {
      stopTick()
      setPlaying(false)
      show(el.currentTime)
      save()
    }
    const onEnded = () => {
      stopTick()
      setPlaying(false)
      show(el.duration)
    }
    const onTimeUpdate = () => {
      if (el.paused) show(el.currentTime)
    }
    const onError = () => {
      stopTick()
      setPlaying(false)
      setFailed(true)
    }
    const onHidden = () => {
      if (document.visibilityState === 'hidden') save()
    }

    el.addEventListener('loadedmetadata', onMeta)
    el.addEventListener('play', onPlay)
    el.addEventListener('pause', onPause)
    el.addEventListener('ended', onEnded)
    el.addEventListener('timeupdate', onTimeUpdate)
    el.addEventListener('error', onError)
    document.addEventListener('visibilitychange', onHidden)
    el.src = url

    return () => {
      stopTick()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onHidden)
      save()
      el.pause()
      el.removeAttribute('src')
      el.load()
      if (isBlob) URL.revokeObjectURL(url)
      elRef.current = null
    }
  }, [source, attempt])

  const play = useCallback(() => {
    void elRef.current?.play().catch(() => {})
  }, [])
  const pause = useCallback(() => elRef.current?.pause(), [])
  const toggle = useCallback(() => {
    const el = elRef.current
    if (!el) return
    if (el.paused) void el.play().catch(() => {})
    else el.pause()
  }, [])

  /** Jump to `seconds` (kept inside the audio). Before the metadata is loaded the jump waits for it. */
  const seek = useCallback((seconds: number) => {
    const el = elRef.current
    if (!el) return
    if (el.readyState < HTMLMediaElement.HAVE_METADATA) {
      pendingSeek.current = Math.max(0, seconds)
      setTime(Math.max(0, seconds))
      return
    }
    el.currentTime = clampTime(seconds, el.duration)
    setTime(el.currentTime)
  }, [])

  const skip = useCallback(
    (delta: number) => {
      const el = elRef.current
      if (el) seek(el.currentTime + delta)
    },
    [seek],
  )

  /** Play from `seconds`. */
  const playFrom = useCallback(
    (seconds: number) => {
      seek(seconds)
      play()
    },
    [seek, play],
  )

  const retry = useCallback(() => {
    pendingSeek.current = elRef.current?.currentTime ?? null
    setFailed(false)
    setAttempt((n) => n + 1)
  }, [])

  return { playing, time, duration, failed, play, pause, toggle, seek, skip, playFrom, retry }
}
