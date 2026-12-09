import { useCallback, useEffect, useRef, useState } from 'react'
import { clampTime } from '../lib/listen.ts'
import type { PlaybackSource } from '../lib/types.ts'

interface Options {
  /** Playback speed. */
  rate: number
  /** Where to start the current source (seconds), e.g. the place the learner stopped last time. */
  startAt: number
  /** Start playing as soon as the source is loaded (used when a queue moves on to the next lesson). */
  autoPlay: boolean
  /** Called now and then while playing, on pause, when the tab is hidden and when the source changes or closes. */
  onSave: (seconds: number) => void
  /** The audio played to its end. */
  onEnded: () => void
}

const SAVE_EVERY_MS = 5000
/** The shown time only changes when it moved at least this much: smooth enough, few renders. */
const TIME_STEP = 0.1

/**
 * Plays whole lessons through ONE media element that lives as long as the screen: a queue moving on
 * to the next lesson only changes its `src`, so browsers that need a tap before playing (iOS) keep
 * allowing playback. A Blob source is played through an object URL created and revoked with it.
 * `time` follows the element: requestAnimationFrame while playing, with timeupdate as a fallback.
 */
export function useListenPlayer(source: PlaybackSource, { rate, startAt, autoPlay, onSave, onEnded }: Options) {
  const elRef = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(startAt)
  const [duration, setDuration] = useState(0)
  const [failed, setFailed] = useState(false)
  /** The source whose metadata has loaded: until it is `source`, `time` may still belong to the previous lesson. */
  const [readySource, setReadySource] = useState<PlaybackSource>(null)
  const sourceRef = useRef<PlaybackSource>(null)
  /** Bumped by retry() to load the source again. */
  const [attempt, setAttempt] = useState(0)

  const rateRef = useRef(rate)
  const startRef = useRef(startAt)
  const autoPlayRef = useRef(autoPlay)
  const saveRef = useRef(onSave)
  const endedRef = useRef(onEnded)
  const pendingSeek = useRef<number | null>(null)
  const played = useRef(false)
  const shownRef = useRef(-1)
  /** The next lesson that handOff() already put in the element (and the URL it plays), until the source effect catches up. */
  const handedOff = useRef<{ source: string | Blob; url: string } | null>(null)

  useEffect(() => {
    rateRef.current = rate
    startRef.current = startAt
    autoPlayRef.current = autoPlay
    saveRef.current = onSave
    endedRef.current = onEnded
    const el = elRef.current
    if (el) el.playbackRate = rate
  }, [rate, startAt, autoPlay, onSave, onEnded])

  // The element and its listeners: created once.
  useEffect(() => {
    const el = new Audio()
    el.preload = 'auto'
    elRef.current = el

    let raf = 0
    const show = (t: number) => {
      if (shownRef.current < 0 || Math.abs(t - shownRef.current) >= TIME_STEP) {
        shownRef.current = t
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
    let disposed = false
    const save = () => {
      if (played.current && !disposed) saveRef.current(el.currentTime)
    }
    const timer = window.setInterval(() => {
      if (!el.paused) save()
    }, SAVE_EVERY_MS)
    // Watchdog: the highlight must never stay behind a playing audio (e.g. after repeat restarted it).
    const watchdog = window.setInterval(() => {
      if (el.paused) return
      show(el.currentTime)
      if (!raf) raf = requestAnimationFrame(tick)
    }, 1000)

    const onLoadStart = () => {
      shownRef.current = -1
      setTime(startRef.current)
      setDuration(0)
      setFailed(false)
    }
    const onMeta = () => {
      setReadySource(sourceRef.current)
      setDuration(Number.isFinite(el.duration) ? el.duration : 0)
      el.playbackRate = rateRef.current
      const target = pendingSeek.current ?? startRef.current
      pendingSeek.current = null
      if (target > 0) {
        el.currentTime = clampTime(target, el.duration)
        show(el.currentTime)
      }
      if (autoPlayRef.current) void el.play().catch(() => {})
    }
    const onPlay = () => {
      played.current = true
      setPlaying(true)
      setFailed(false)
      if (!raf) raf = requestAnimationFrame(tick)
    }
    const onPause = () => {
      // A late "pause" (iOS can deliver the one of the end of the audio after repeat already restarted it)
      // must not stop the clock of a playing element.
      if (!el.paused) return
      stopTick()
      setPlaying(false)
      show(el.currentTime)
      save()
    }
    const onEnd = () => {
      stopTick()
      setPlaying(false)
      show(el.duration)
      endedRef.current() // repeat restarts the audio from here
    }
    // Also while playing: a safety net for when requestAnimationFrame stops (iOS after the screen was
    // locked or the app was in the background) while the audio goes on.
    const onTimeUpdate = () => {
      show(el.currentTime)
      if (!el.paused && !raf) raf = requestAnimationFrame(tick)
    }
    const onError = () => {
      // An error while no source is set (we clear it ourselves) is not a failure.
      if (!el.getAttribute('src')) return
      stopTick()
      setPlaying(false)
      setFailed(true)
    }
    const onHidden = () => {
      if (document.visibilityState === 'hidden') {
        save()
        return
      }
      // Back in view: catch up with the audio and make sure the clock is running if it is playing.
      show(el.currentTime)
      if (!el.paused) {
        cancelAnimationFrame(raf)
        raf = requestAnimationFrame(tick)
      }
    }

    el.addEventListener('loadstart', onLoadStart)
    el.addEventListener('loadedmetadata', onMeta)
    el.addEventListener('play', onPlay)
    el.addEventListener('pause', onPause)
    el.addEventListener('ended', onEnd)
    el.addEventListener('timeupdate', onTimeUpdate)
    el.addEventListener('playing', onTimeUpdate)
    el.addEventListener('error', onError)
    document.addEventListener('visibilitychange', onHidden)

    return () => {
      // Save where the audio is BEFORE tearing it down: removing the source resets currentTime to 0, and a
      // save of 0 would erase the position (the card of the lesson would lose its progress bar).
      save()
      disposed = true
      stopTick()
      window.clearInterval(timer)
      window.clearInterval(watchdog)
      document.removeEventListener('visibilitychange', onHidden)
      el.pause()
      el.removeAttribute('src')
      el.load()
      elRef.current = null
    }
  }, [])

  // The source: set when it changes; the previous one is saved and released.
  useEffect(() => {
    const el = elRef.current
    if (!el || !source) return
    played.current = false
    sourceRef.current = source
    const isBlob = typeof source !== 'string'
    const handed = handedOff.current !== null && handedOff.current.source === source ? handedOff.current : null
    const url = handed ? handed.url : isBlob ? URL.createObjectURL(source) : source
    if (handed) {
      // handOff() started this audio already (inside the "ended" event): do not load it again, which would
      // restart it. If the metadata arrived before this effect ran, catch up with it.
      handedOff.current = null
      if (el.readyState >= HTMLMediaElement.HAVE_METADATA) {
        setReadySource(source)
        setDuration(Number.isFinite(el.duration) ? el.duration : 0)
      }
    } else {
      handedOff.current = null
      el.src = url
    }
    el.playbackRate = rateRef.current
    return () => {
      // The element already plays the next lesson (handOff): leave it alone.
      if (handedOff.current !== null) {
        played.current = false
        if (isBlob) URL.revokeObjectURL(url) // the element has moved on to the next lesson's URL
        return
      }
      // When the whole screen closes the element effect (declared first) has already saved and cleared the
      // element: do not save its reset time (0) over the real position.
      if (played.current && elRef.current) saveRef.current(el.currentTime)
      played.current = false
      el.pause()
      el.removeAttribute('src')
      el.load()
      if (isBlob) URL.revokeObjectURL(url)
    }
  }, [source, attempt])

  /**
   * Start another lesson (a URL, or a Blob that is already in memory) from inside the "ended" event, before React has rendered it. The iPhone
   * suspends a page whose audio has stopped, so with the screen off the next lesson must begin in the same
   * breath as the last one ends: a render, then loading, then play() comes too late and the lock screen
   * shows a clock running over silence. The source effect then adopts what is already playing.
   */
  const handOff = useCallback((next: string | Blob) => {
    const el = elRef.current
    if (!el) return
    const url = typeof next === 'string' ? next : URL.createObjectURL(next)
    handedOff.current = { source: next, url }
    sourceRef.current = next
    startRef.current = 0
    pendingSeek.current = null
    autoPlayRef.current = true
    played.current = false
    el.src = url
    el.playbackRate = rateRef.current
    void el.play().catch(() => {})
  }, [])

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
    shownRef.current = el.currentTime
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

  return { playing, time, duration, failed, ready: readySource === source, play, pause, toggle, seek, skip, playFrom, handOff, retry }
}
