import { assetUrl, lessonAudioUrl } from '../lib/catalog.ts'
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useLang } from '../hooks/useLang.ts'
import { useListenPlayer } from '../hooks/useListenPlayer.ts'
import {
  activeSentenceIndex,
  formatDuration,
  formatCountdown,
  formatRate,
  loadListenPrefs,
  SHADOW_FACTORS,
  nextSentenceStart,
  previousSentenceStart,
  reachedEnd,
  saveListenPrefs,
  sleepRemaining,
  SLEEP_MINUTES,
  SPEEDS,
  TEXT_SIZES,
  type ListenPrefs,
} from '../lib/listen.ts'
import { afterEnd, type AfterEnd, makeOrder, modeFor, modeOf, nextMode, positionOf, settingsOf, stepPosition } from '../lib/playlist.ts'
import { countsListen, hasSteps, isShadowStep, lastStep, stepKind, viewOfStep, type SpecialMode, type StepView } from '../lib/cinemaModes.ts'
import { parseMusic, pickTrack, type MusicTrack } from '../lib/music.ts'
import { shadowPauseMs, shadowStep } from '../lib/shadow.ts'
import { availableSubLangs, subLabel, subShort, subText } from '../lib/subtitles.ts'
import { FamLogo } from './brand/FamLogo.tsx'
import { BackIcon, LineIcon, PencilIcon } from './icons.tsx'
import type { MediaLesson, PlaybackSource, StaticLesson, TimedSentence } from '../lib/types.ts'

type LessonItem = StaticLesson | MediaLesson

interface Props {
  /** The lessons to listen to, in list order (one lesson = a normal single listen). */
  queue: LessonItem[]
  /** Index in `queue` of the lesson to start with; its source is already resolved. */
  index: number
  source: PlaybackSource
  /** Where to continue the first lesson from (seconds); 0 starts at the beginning. */
  startAt: number
  /** Finds where a lesson's audio comes from; undefined when it cannot be opened. */
  resolveSource: (lesson: LessonItem) => Promise<PlaybackSource | undefined>
  /** Playback reached the end of the last sentence of a lesson: counts as one listen. */
  onFinished: (lessonId: string, shadowed: boolean) => void
  /** Where the learner is in a lesson (seconds); saved so it can be continued. */
  onPosition: (lessonId: string, seconds: number) => void
  onBack: () => void
  /** Leave the player and practise writing (dictation) the lesson that is playing. */
  onDictate: (lesson: StaticLesson | MediaLesson) => void
  /** Current theme and its switch (the top bar with the usual switch is hidden while listening). */
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  /** The "well done" card is on screen: what comes after the end of a lesson waits until it is gone. */
}

interface Current {
  lesson: LessonItem
  source: PlaybackSource
  startAt: number
  autoPlay: boolean
}

/** Two touches this close together (ms) are a double tap, which brings the hidden bars back. */
const DOUBLE_TAP_MS = 350
/** The music keeps playing this long (ms) between two lessons of a list; after it the music stops if the next one never started. */
const MUSIC_HOLD_MS = 6000
/** After the lesson stops, the music waits this long (ms) before pausing, so a lesson that goes straight on does not pause it. */
const MUSIC_PAUSE_DELAY_MS = 400
/** The bars (and the cinema top row) fade this long after the last touch or after playback starts. */
const BARS_HIDE_MS = 2500
/** On the listen screen while the lesson is paused the bars wait longer before they hide. */
const BARS_HIDE_PAUSED_MS = 5000

/** After the learner scrolls by hand, auto-scroll stays off for this long. */
const MANUAL_SCROLL_PAUSE_MS = 3000

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/** The page is hidden (the screen is off or another app is in front): there is nobody to watch a card or wait for. */
const inBackground = (): boolean => document.visibilityState === 'hidden'
/** How long the caption of a F / A / M round stays before the lesson plays. */
const CAPTION_MS = 3000

export function Listen({ queue, index, source, startAt, resolveSource, onFinished, onPosition, onBack, onDictate, theme, onToggleTheme }: Props) {
  const { m: t } = useLang()
  const [prefs, setPrefs] = useState<ListenPrefs>(loadListenPrefs)
  // A list starts playing at once; a single lesson waits for the play button (browsers may block autoplay).
  const [current, setCurrent] = useState<Current>({ lesson: queue[index], source, startAt, autoPlay: queue.length > 1 })
  const [order, setOrder] = useState<number[]>(() => makeOrder(queue.length, index, loadListenPrefs().shuffle))
  const [pos, setPos] = useState(() => positionOf(order, index))
  const [queueError, setQueueError] = useState('')
  const lesson = current.lesson
  const sentences: TimedSentence[] = useMemo(() => lesson.sentences, [lesson])
  // One button for repeat and shuffle; shuffle only exists for a list.
  const mode = modeFor(modeOf(prefs.repeat, prefs.shuffle), queue.length)
  const repeat = settingsOf(mode).repeat
  const [speedOpen, setSpeedOpen] = useState(false)
  const [shadowOpen, setShadowOpen] = useState(false)
  const [showJump, setShowJump] = useState(false)
  /** Sentences whose text the learner revealed with the eye button while subtitles are off. */
  const [revealed, setRevealed] = useState<ReadonlySet<number>>(new Set())
  // Shadow mode: after each sentence the audio pauses so the learner can say it back (not remembered between visits).
  const [shadow, setShadow] = useState(false)
  /** The pause that is running (ms), for the countdown bar. */
  const [waiting, setWaiting] = useState<{ ms: number; at: number; idx: number } | null>(null)
  const shadowOn = useRef(false)
  const shadowCur = useRef(-1)
  const waitTimer = useRef(0)
  /** Only to render again after something was left in a ref (a step waiting to run). */
  const [, setRenders] = useState(0)
  const shadowApi = useRef<{ begin: (i: number) => void; finish: (i: number) => void }>({ begin: () => {}, finish: () => {} })
  const cancelWait = useCallback(() => {
    window.clearTimeout(waitTimer.current)
    waitTimer.current = 0
    setWaiting(null)
  }, [])
  /** The learner moved by hand: whatever pause was running is over and the sentence to follow is chosen again. */
  const userMoved = useCallback(() => {
    cancelWait()
    shadowCur.current = -1
  }, [cancelWait])

  // A listen is counted once per pass: it re-arms when the learner goes back before the last sentence.
  const finished = useRef(false)
  // Special cinema modes (F / A / M): nothing is scored, and A / M also walk through steps.
  const [special, setSpecial] = useState<SpecialMode>('none')
  const [step, setStep] = useState(0)
  const [stepView, setStepView] = useState<StepView | null>(null) // what A / M show right now; null = the learner's own EN / VN switches
  const specialRef = useRef<SpecialMode>('none')
  useEffect(() => {
    specialRef.current = special
  }, [special])
  const currentRef = useRef(current)
  const save = useCallback(
    (seconds: number) => {
      if (!finished.current && countsListen(specialRef.current)) onPosition(currentRef.current.lesson.id, seconds)
    },
    [onPosition],
  )
  /** Count one listen (once per pass) and give the XP; `shadowed` lessons give more. */
  const finishLesson = useCallback(
    (shadowed: boolean) => {
      if (finished.current || !countsListen(specialRef.current)) return
      finished.current = true
      onFinished(currentRef.current.lesson.id, shadowed)
    },
    [onFinished],
  )
  // Latest queue handlers for the audio's "ended" event and the lock screen.
  const queueHandlers = useRef({ onEnded: () => {}, goStep: (_dir: 1 | -1) => {} })
  /** What to do after the last shadow pause: replay the lesson or move on to the next one. */
  const pendingStep = useRef<AfterEnd | null>(null)
  const onEnded = useCallback(() => queueHandlers.current.onEnded(), [])
  const player = useListenPlayer(current.source, { rate: prefs.rate, startAt: current.startAt, autoPlay: current.autoPlay, onSave: save, onEnded })
  const { time, duration, playing, handOff } = player
  /**
   * Set when a lesson ends and the next one (or a replay) is about to start by itself. The background music then keeps
   * playing through the gap instead of being paused and started again: with the screen off a music `play()` that is not
   * answering a touch can be refused, and the music stayed silent until the next lesson, while a pause between lessons
   * could also let the phone suspend the page.
   */
  const musicHold = useRef(false)
  const playingRef = useRef(false)
  useEffect(() => {
    playingRef.current = playing
  }, [playing])
  const playRef = useRef(player.play)
  useEffect(() => {
    playRef.current = player.play
  }, [player.play])

  // ---- cinema special modes
  const shadowBefore = useRef(false)
  const [caption, setCaption] = useState<{ mode: SpecialMode; step: number; held: boolean; title?: string } | null>(null)
  /** The running caption, so the play / pause button can hold it (pause) or end it now (play). */
  const captionRun = useRef<{ done: () => void; hold: () => void; held: boolean } | null>(null)
  /** The play button shows "pause" while a caption counts down (the lesson is about to play), "play" once it is held. */
  const shownPlaying = caption ? !caption.held : playing
  const captionTimer = useRef(0)
  const captionStop = useRef(() => {
    captionRun.current = null
  })
  useEffect(
    () => () => {
      window.clearTimeout(captionTimer.current)
      captionStop.current()
    },
    [],
  )
  /** The caption of the method (which subtitles this round has) is shown for CAPTION_MS, then `then` starts the audio. */
  const showCaption = useCallback((n: number, mode: SpecialMode, then: () => void, title?: string) => {
    window.clearTimeout(captionTimer.current)
    captionStop.current()
    setCaption({ mode, step: n, held: false, title })
    const done = () => {
      window.clearTimeout(captionTimer.current)
      captionStop.current()
      setCaption(null)
      then()
    }
    // The screen went off during the caption: iOS may never run the timer of a page that is not playing, so start at once
    // (unless the learner paused it: then it waits for them).
    const onHide = () => {
      if (document.visibilityState === 'hidden' && !run.held) done()
    }
    const run = {
      done,
      held: false,
      hold: () => {
        window.clearTimeout(captionTimer.current)
        run.held = true
        setCaption((c) => c && { ...c, held: true })
      },
    }
    captionRun.current = run
    document.addEventListener('visibilitychange', onHide)
    captionTimer.current = window.setTimeout(done, CAPTION_MS)
    captionStop.current = () => {
      document.removeEventListener('visibilitychange', onHide)
      captionRun.current = null
    }
  }, [])
  /** Show step `n` of A / M and play the lesson again from its start. */
  function goToStep(n: number, mode: SpecialMode) {
    setStep(n)
    setStepView(viewOfStep(mode, n))
    setShadow(isShadowStep(mode, n))
    userMoved()
    if (inBackground()) {
      player.playFrom(0) // nobody sees the caption, and a page that is not playing is suspended soon
      return
    }
    player.pause()
    player.seek(0)
    showCaption(n, mode, () => player.play(), n === 0 ? current.lesson.title : undefined)
  }
  /** The last step of A / M is over: a list goes on with the next lesson, whose steps start from the first one; a single lesson stops. */
  function endCycle() {
    const next = afterEnd(queue.length, pos, repeat)
    if (next.kind === 'replay') goToStep(0, special)
    else if (next.kind === 'goto') {
      setStep(0)
      setStepView(viewOfStep(special, 0))
      setShadow(false)
      void goToPos(next.pos, order, true)
    }
  }
  /** F / A / M button: pressing the active one goes back to the normal mode. */
  function pickSpecial(kind: 'F' | 'A' | 'M') {
    const next: SpecialMode = special === kind ? 'none' : kind
    if (special === 'none' && next !== 'none') shadowBefore.current = shadow
    setSpecial(next)
    specialRef.current = next
    if (hasSteps(next)) goToStep(0, next)
    else {
      window.clearTimeout(captionTimer.current)
      captionStop.current()
      setCaption(null)
      setStepView(null) // the normal mode goes back to the learner's switches
      setStep(0)
      if (hasSteps(special)) {
        userMoved()
        setShadow(shadowBefore.current) // A / M had their own shadow setting
      }
    }
  }
  function leaveCinema() {
    if (special !== 'none') pickSpecial(special)
    setCinema(false)
  }

  // After the source changed (a new lesson): the lesson id and the counting flag follow. This runs
  // after the player released the previous lesson, which still saw the old values.
  useEffect(() => {
    currentRef.current = current
    finished.current = false
  }, [current])

  /**
   * The audio of the lesson that follows, read into memory while this one plays. With the screen off the next lesson must
   * start inside the "ended" event (see handOff), and a file still to be fetched (or read from storage, for a lesson the
   * learner added) leaves the page silent long enough for the phone to suspend it: the list then stops after one lesson.
   */
  const prefetched = useRef<{ id: string; source: PlaybackSource } | null>(null)
  const resolveRef = useRef(resolveSource)
  useEffect(() => {
    resolveRef.current = resolveSource
  }, [resolveSource])
  useEffect(() => {
    const step = afterEnd(queue.length, pos, repeat)
    const next = step.kind === 'goto' ? queue[order[step.pos]] : undefined
    if (!next || prefetched.current?.id === next.id) return
    prefetched.current = null
    let stale = false
    void (async () => {
      try {
        const source = next.kind === 'static' ? await (await fetch(lessonAudioUrl(next))).blob() : await resolveRef.current(next)
        if (!stale && source) prefetched.current = { id: next.id, source }
      } catch {
        // No luck (offline, a failed read): the next lesson is loaded the usual way when its turn comes.
      }
    })()
    return () => {
      stale = true
    }
  }, [queue, order, pos, repeat])

  /** Move to the lesson at `newPos` in the play order and start it. */
  const goToPos = useCallback(
    async (newPos: number, newOrder: number[], captioned = false) => {
      const next = queue[newOrder[newPos]]
      if (!next) return
      const ready = prefetched.current?.id === next.id ? prefetched.current.source : null
      prefetched.current = null
      // Start the next lesson's audio right now, inside the "ended" event (see handOff), unless a caption has to come first
      // (cinema, not in the background). Not only when the page reports itself hidden: iOS can keep saying "visible" for a
      // locked screen while audio plays, and then anything that waits (a timer, a caption) never runs.
      if (inBackground() || !captioned) {
        if (ready) handOff(ready)
        else if (next.kind === 'static') handOff(lessonAudioUrl(next))
      }
      const src = ready ?? (await resolveSource(next))
      if (src === undefined) {
        setQueueError(t.listen.openFailed(next.title))
        return
      }
      setQueueError('')
      setOrder(newOrder)
      setPos(newPos)
      setRevealed(new Set())
      userMoved() // no pause carries over to the next lesson
      // F / A / M: the next lesson waits for the caption of its first round (not when the screen is off).
      const hold = captioned && !inBackground()
      if (hold) showCaption(0, specialRef.current, () => playRef.current(), next.title)
      setCurrent({ lesson: next, source: src, startAt: 0, autoPlay: !hold })
      window.scrollTo(0, 0)
    },
    [queue, resolveSource, userMoved, handOff, t, showCaption],
  )

  useEffect(() => {
    const run = (step: AfterEnd) => {
      musicHold.current = true
      window.setTimeout(() => {
        // The next lesson never started (it failed to load): stop holding the music.
        if (musicHold.current && !playingRef.current) {
          musicHold.current = false
          musicEl.current?.pause()
        }
      }, MUSIC_HOLD_MS)
      if (step.kind === 'replay') {
        if (cinema && !inBackground()) {
          player.pause()
          player.seek(0)
          showCaption(0, 'none', () => player.play(), current.lesson.title) // cinema: the title first, then the lesson again
        } else player.playFrom(0)
      } else if (step.kind === 'goto') void goToPos(step.pos, order, cinema)
    }
    /** The lesson is over (for shadow mode: its last pause too): carry on as the play mode says. */
    const endLesson = () => {
      const step = afterEnd(queue.length, pos, repeat)
      if (step.kind === 'stop') return
      // Carry on at once, even while the "well done" card is showing (it floats over the screen): a page that is not
      // playing is suspended by iOS within seconds of the screen going off, and iOS does not always say the page is hidden
      // then, so waiting for the card to go (a timer) could leave the list stopped after its first lesson.
      run(step)
    }
    queueHandlers.current = {
      // The audio reached its end. In shadow mode the last sentence still gets its pause first.
      onEnded: () => {
        if (!shadowOn.current) {
          // The audio played to its end, so this is a finished listen even if the clock (`time`) has not
          // reported it yet: count it now, or the repeat below would restart the lesson before it is counted.
          if (sentences.length > 0) finishLesson(false) // does nothing in F / A / M
          if (hasSteps(special)) {
            // A / M: the next step (the lesson again, other subtitles); after the last one everything stops.
            if (step < lastStep(special)) goToStep(step + 1, special)
            else endCycle()
            return
          }
          endLesson()
        }        else if (sentences.length > 0 && !waitTimer.current) shadowApi.current.begin(sentences.length - 1)
      },
      goStep: (dir) => {
        cancelWait()
        shadowCur.current = -1
        pendingStep.current = null
        const to = stepPosition(queue.length, pos, dir, repeat)
        if (to === null) return
        // F / A / M: another lesson starts again from the first round of the mode, with its caption.
        if (hasSteps(special)) {
          setStep(0)
          setStepView(viewOfStep(special, 0))
          setShadow(false)
        }
        void goToPos(to, order, hasSteps(special) || cinema)
      },
    }
    // The last shadow pause of the lesson is over: carry on now.
    if (pendingStep.current) {
      const step = pendingStep.current
      pendingStep.current = null
      run(step)
    }
  })

  // Pressing play (or anything that starts the audio) cancels a step that was waiting.
  useEffect(() => {
    if (playing) pendingStep.current = null
  }, [playing])

  const canStep = (dir: 1 | -1) => stepPosition(queue.length, pos, dir, repeat) !== null

  /** The play-mode button: next mode; a change of shuffle re-makes the play order around the current lesson. */
  function cycleMode() {
    const next = nextMode(mode, queue.length)
    const settings = settingsOf(next)
    updatePrefs(settings)
    if (settings.shuffle !== (mode === 'shuffle')) {
      const currentIndex = queue.indexOf(lesson)
      const newOrder = makeOrder(queue.length, currentIndex, settings.shuffle)
      setOrder(newOrder)
      setPos(positionOf(newOrder, currentIndex))
    }
  }

  // During a shadow pause the sentence to say stays highlighted (the clock has already reached the next one).
  const active = useMemo(() => {
    if (waiting) return waiting.idx
    if (!player.ready) return -1 // `time` still belongs to the previous lesson: do not light (and scroll to) a wrong sentence
    const a = activeSentenceIndex(sentences, time)
    // Sentences overlap a little: in shadow mode the next one is not lit while the previous is still being said (no flicker before the pause).
    return shadow && a > 0 && time < sentences[a - 1].end - 0.03 ? a - 1 : a
  }, [sentences, time, waiting, shadow, player.ready])
  // Translation languages this lesson has; the learner's preferred one is used when it is among them.
  const subLangs = useMemo(() => availableSubLangs(sentences), [sentences])
  const subLang = subLangs.includes(prefs.subLang) ? prefs.subLang : null

  useEffect(() => {
    if (!player.ready) return // `time` may still belong to the previous lesson
    if (reachedEnd(sentences, time, duration)) {
      // In shadow mode the lesson counts after the pause of the last sentence (see finishWait), not when it stops playing.
      if (!shadow) finishLesson(false)
    } else if (finished.current && sentences.length > 0 && time < sentences[sentences.length - 1].start) {
      finished.current = false
    }
  }, [sentences, time, duration, shadow, finishLesson, player.ready])

  function updatePrefs(patch: Partial<ListenPrefs>) {
    const next = { ...prefs, ...patch }
    setPrefs(next)
    saveListenPrefs(next)
    if (patch.showText !== undefined || patch.showSub !== undefined || patch.subLang !== undefined) setRevealed(new Set()) // the switches decide again
  }

  const toggleReveal = useCallback((i: number) => {
    setRevealed((set) => {
      const next = new Set(set)
      if (!next.delete(i)) next.add(i)
      return next
    })
  }, [])

  // ---- auto-scroll to the active sentence, unless the learner scrolled by hand a moment ago
  const listRef = useRef<HTMLOListElement>(null)
  const manualUntil = useRef(0)

  const scrollToActive = useCallback((smooth: boolean) => {
    const row = listRef.current?.querySelector<HTMLElement>('[data-active="true"]')
    row?.scrollIntoView({ block: 'center', behavior: smooth && !reducedMotion() ? 'smooth' : 'auto' })
  }, [])

  useEffect(() => {
    const onUser = () => {
      manualUntil.current = Date.now() + MANUAL_SCROLL_PAUSE_MS
      setShowJump(true)
    }
    window.addEventListener('wheel', onUser, { passive: true })
    window.addEventListener('touchmove', onUser, { passive: true })
    return () => {
      window.removeEventListener('wheel', onUser)
      window.removeEventListener('touchmove', onUser)
    }
  }, [])

  // A new lesson starts at its top, whatever the learner did to the previous list (scrolled by hand, celebration card).
  // Done after the render: scrolling in goToPos ran while the old list was still on the screen.
  useEffect(() => {
    manualUntil.current = 0
    window.scrollTo(0, 0)
    const id = window.setTimeout(() => setShowJump(false), 0)
    return () => window.clearTimeout(id)
  }, [current.lesson])

  useEffect(() => {
    if (active < 0 || Date.now() < manualUntil.current) return
    scrollToActive(true)
    const id = window.setTimeout(() => setShowJump(false), 0) // auto-scroll is back: no jump button needed
    return () => window.clearTimeout(id)
  }, [active, scrollToActive])

  function backToActive() {
    manualUntil.current = 0
    setShowJump(false)
    scrollToActive(true)
  }

  // ---- shadow mode: pause after each sentence, then go on with the next one
  function beginWait(i: number) {
    if (inBackground()) {
      // The screen is off: a pause would end the audio session and iOS would suspend the page, so the lesson
      // would never go on. Keep playing; only the last sentence still ends the lesson.
      if (i + 1 < sentences.length) shadowCur.current = i + 1
      else finishWait(i)
      return
    }
    player.pause()
    const ms = shadowPauseMs(sentences[i], prefs.rate, prefs.shadowFactor)
    setWaiting({ ms, at: Date.now(), idx: i })
    window.clearTimeout(waitTimer.current)
    waitTimer.current = window.setTimeout(() => shadowApi.current.finish(i), ms)
  }
  function finishWait(i: number) {
    cancelWait()
    if (i + 1 < sentences.length) {
      shadowCur.current = i + 1
      player.playFrom(sentences[i + 1].start)
    } else if (hasSteps(special)) {
      shadowCur.current = -1 // the shadow step of M is over: its last step (plain playback) comes next
      if (step < lastStep(special)) goToStep(step + 1, special)
      else endCycle()
    } else {
      shadowCur.current = -1
      finishLesson(true) // only now: the last sentence has been said
      // The next step (repeat, next lesson) runs in the render that follows, with nothing to wait for.
      const step = afterEnd(queue.length, pos, repeat)
      if (step.kind !== 'stop') {
        pendingStep.current = step
        setRenders((n) => n + 1)
      }
    }
  }
  useEffect(() => {
    shadowApi.current = { begin: beginWait, finish: finishWait }
  })
  // The screen goes off during a shadow pause or a waiting step: carry on now (see inBackground).
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState !== 'hidden') return
      if (waitTimer.current) shadowApi.current.finish(shadowCur.current)
    }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [])
  // The lock screen and the control centre show the right play / pause button.
  useEffect(() => {
    if (!playing && musicHold.current) return // between two lessons of a list: still "playing" for the lock screen
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused'
  }, [playing])
  useEffect(() => {
    shadowOn.current = shadow
  }, [shadow])
  useEffect(() => () => window.clearTimeout(waitTimer.current), [])
  useEffect(() => {
    if (!shadow || !playing || waiting) return
    const step = shadowStep(sentences, shadowCur.current, time)
    shadowCur.current = step.cur
    if (step.ended) shadowApi.current.begin(step.cur)
  }, [shadow, playing, waiting, time, sentences])

  /** The play button: during a pause it means "done, next sentence". */
  const toggle = () => {
    const run = captionRun.current
    if (run) {
      // A F / A / M caption is showing: pause holds it until the learner presses play, which starts the lesson at once.
      if (run.held) run.done()
      else run.hold()
    } else if (waitTimer.current) shadowApi.current.finish(shadowCur.current)
    else player.toggle()
  }
  const skip = (delta: number) => {
    userMoved()
    player.skip(delta)
  }
  const playSentence = useCallback(
    (i: number) => {
      userMoved()
      player.playFrom(sentences[i].start)
    },
    [player, sentences, userMoved],
  )
  const goPrevious = () => {
    userMoved()
    player.playFrom(previousSentenceStart(sentences, time))
  }
  const goNext = () => {
    const to = nextSentenceStart(sentences, time)
    userMoved()
    if (to !== null) player.playFrom(to)
  }

  // Latest handlers for the keyboard and lock-screen callbacks, which are registered only once.
  const latest = useRef({ toggle, pause: player.pause, skip, goPrevious, goNext, goStep: (_dir: 1 | -1) => {}, many: false })
  useEffect(() => {
    latest.current = { toggle, pause: player.pause, skip, goPrevious, goNext, goStep: (dir: 1 | -1) => queueHandlers.current.goStep(dir), many: queue.length > 1 }
  })

  // ---- sleep timer: playback pauses by itself when the time is up
  const [sleep, setSleep] = useState<{ minutes: number; endsAt: number } | null>(null)
  const [sleepLeft, setSleepLeft] = useState(0)
  const [sleepOpen, setSleepOpen] = useState(false)
  useEffect(() => {
    if (!sleep) return
    const check = () => {
      const left = sleepRemaining(sleep.endsAt, Date.now())
      if (left <= 0) {
        latest.current.pause()
        setSleep(null)
      }
      setSleepLeft(left)
    }
    const first = window.setTimeout(check, 0)
    const id = window.setInterval(check, 1000)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(id)
    }
  }, [sleep])

  // ---- keyboard: Space plays/pauses, ← / → previous / next sentence
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return
      const t = e.target as HTMLElement | null
      if (t?.closest('button, input, select, textarea, [role="tab"]')) return
      if (e.key === ' ') {
        e.preventDefault()
        latest.current.toggle()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        latest.current.goPrevious()
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        latest.current.goNext()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // ---- lock-screen controls (title, play/pause, back/forward) when the browser has them
  useEffect(() => {
    if (!('mediaSession' in navigator)) return
    const ms = navigator.mediaSession
    try {
      ms.metadata = new MediaMetadata({ title: lesson.title, artist: 'FAM' })
      ms.setActionHandler('play', () => latest.current.toggle())
      ms.setActionHandler('pause', () => latest.current.toggle())
      ms.setActionHandler('seekbackward', () => latest.current.skip(-5))
      ms.setActionHandler('seekforward', () => latest.current.skip(5))
      // With a list, the lock-screen "previous / next" move between lessons; otherwise between sentences.
      ms.setActionHandler('previoustrack', () => (latest.current.many ? latest.current.goStep(-1) : latest.current.goPrevious()))
      ms.setActionHandler('nexttrack', () => (latest.current.many ? latest.current.goStep(1) : latest.current.goNext()))
    } catch {
      /* some actions are not supported everywhere */
    }
    return () => {
      for (const a of ['play', 'pause', 'seekbackward', 'seekforward', 'previoustrack', 'nexttrack'] as const) {
        try {
          ms.setActionHandler(a, null)
        } catch {
          /* ignore */
        }
      }
      ms.metadata = null
    }
  }, [lesson.title])

  useEffect(() => {
    if (!('mediaSession' in navigator) || !(duration > 0)) return
    try {
      navigator.mediaSession.setPositionState({ duration, position: Math.min(time, duration), playbackRate: prefs.rate })
    } catch {
      /* ignore */
    }
  }, [time, duration, prefs.rate])

  const total = duration || lesson.duration

  // ---- cinema mode: one sentence at a time on a black screen; a gap between sentences keeps the last one
  const [cinema, setCinema] = useState(false)
  const cinemaTap = useRef(0) // time of the last tap on the cinema screen (double tap = leave)
  // The close button shows for a second when the mode opens, then hides; a tap on the screen brings it back.
  const [exitShown, setExitShown] = useState(0) // counts the "show" requests: each one restarts the timer
  const [exitVisible, setExitVisible] = useState(false)
  const [barVisible, setBarVisible] = useState(true) // the control bar stays a second longer than the close button
  // The bars hide by themselves, 2.5 s after the lesson starts playing (and in cinema or shadow mode), or 5 s without a touch while it
  // is paused; touching the screen brings them back.
  // In shadow mode the lesson stops after every sentence: the bars must not come back at each pause (nor the countdown in them).
  const hideAfter = cinema || playing || shadow ? BARS_HIDE_MS : BARS_HIDE_PAUSED_MS
  useEffect(() => {
    const show = window.setTimeout(() => {
      setExitVisible(true)
      setBarVisible(true)
    }, 0)
    const hide = window.setTimeout(() => setExitVisible(false), hideAfter)
    const hideBar = window.setTimeout(() => setBarVisible(false), hideAfter)
    return () => {
      window.clearTimeout(show)
      window.clearTimeout(hide)
      window.clearTimeout(hideBar)
    }
  }, [hideAfter, cinema, exitShown])
  // The tap that wakes hidden bars must not also press whatever lies under them (a sentence would start playing while paused).
  const barsHidden = useRef(false)
  const swallowClickUntil = useRef(0)
  useEffect(() => {
    if (cinema) return
    // Hidden bars come back only on a double tap (two touches within DOUBLE_TAP_MS); a single touch leaves them hidden and
    // does what it normally does. While the bars show, any touch keeps them up.
    let lastDown = 0
    const wake = () => {
      const now = Date.now()
      const double = now - lastDown < DOUBLE_TAP_MS
      lastDown = now
      if (barsHidden.current) {
        if (!double) return
        lastDown = 0
        swallowClickUntil.current = now + 500 // the second tap only wakes the bars; it must not press what lies under them
      }
      setExitShown((n) => n + 1)
    }
    const swallow = (e: MouseEvent) => {
      if (Date.now() < swallowClickUntil.current) {
        swallowClickUntil.current = 0
        e.stopPropagation()
        e.preventDefault()
      }
    }
    window.addEventListener('pointerdown', wake, { passive: true, capture: true })
    window.addEventListener('click', swallow, { capture: true })
    return () => {
      window.removeEventListener('pointerdown', wake, { capture: true })
      window.removeEventListener('click', swallow, { capture: true })
    }
  }, [playing, cinema])
  // The jump-to-current button sits just above the control bar, whatever height the bar has (its padding and safe area differ per phone).
  const barRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const bar = barRef.current
    const box = bar?.parentElement
    if (!bar || !box || typeof ResizeObserver === 'undefined') return
    const set = () => box.style.setProperty('--listen-bar-h', `${bar.offsetHeight}px`)
    set()
    const watcher = new ResizeObserver(set)
    watcher.observe(bar)
    return () => watcher.disconnect()
  }, [])
  const barsFaded = !barVisible && !speedOpen && !shadowOpen && !sleepOpen
  useEffect(() => {
    barsHidden.current = barsFaded
  }, [barsFaded])
  // Background music (instrumental, already quiet in the file): on the listen screen and in cinema mode, only while the lesson plays.
  const [tracks, setTracks] = useState<MusicTrack[]>([])
  const [music, setMusic] = useState(-1)
  const lastTrack = useRef(-1)
  const musicEl = useRef<HTMLAudioElement | null>(null)
  /** Reads the track list (the manifest is not cached offline, so a failed read is simply tried again at the next tap). */
  const loadTracks = (): Promise<MusicTrack[]> =>
    fetch(assetUrl('music/index.json'))
      .then((r) => (r.ok ? r.json() : []))
      .then((raw) => {
        const list = parseMusic(raw)
        setTracks(list)
        return list
      })
      .catch(() => [])
  useEffect(() => {
    void loadTracks()
  }, [])
  const track = music >= 0 ? tracks[music] : undefined
  useEffect(() => {
    if (!track) {
      musicEl.current?.pause()
      return
    }
    const el = musicEl.current ?? (musicEl.current = new Audio())
    el.loop = true
    const url = assetUrl(`music/${track.file}`)
    const changed = !el.src.endsWith(url)
    if (changed) el.src = url
    if (playing) {
      musicHold.current = false
      if (changed || el.paused) void el.play().catch(() => {})
      return
    }
    // The lesson stopped. At the end of a lesson the "pause" arrives before the "ended" that sets the hold and before the next
    // lesson starts, so wait a moment: the music is paused only if the lesson really stays stopped.
    const id = window.setTimeout(() => {
      if (!musicHold.current && !playingRef.current) el.pause()
    }, MUSIC_PAUSE_DELAY_MS)
    return () => window.clearTimeout(id)
  }, [track, playing])
  // Back from a locked screen: the music may have been refused or paused meanwhile; start it again while the lesson plays.
  useEffect(() => {
    const onShow = () => {
      const el = musicEl.current
      if (document.visibilityState === 'visible' && el && el.paused && el.src && playingRef.current) void el.play().catch(() => {})
    }
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [])
  useEffect(() => () => musicEl.current?.pause(), [])
  /** The music on / off button; the same one sits in the listen screen's top row and in the cinema's. */
  const turnMusicOn = (list: MusicTrack[]) => {
    const next = pickTrack(lastTrack.current, list.length)
    if (next < 0) return
    lastTrack.current = next
    setMusic(next)
  }
  const musicButton = (className: string) => (
    <button
      className={className}
      aria-pressed={music >= 0}
      aria-label={track ? t.listen.music(track.title) : t.listen.musicOff}
      title={track ? `${t.listen.music(track.title)}${track.credit ? ` · ${track.credit}` : ''}` : t.listen.musicOff}
      onClick={() => {
        if (music >= 0) setMusic(-1)
        else if (tracks.length > 0) turnMusicOn(tracks)
        else void loadTracks().then(turnMusicOn)
      }}
    >
      <MusicIcon />
    </button>
  )
  const [held, setHeld] = useState({ lesson: current.lesson, idx: -1 })
  if (held.lesson !== current.lesson) setHeld({ lesson: current.lesson, idx: -1 })
  else if (active >= 0 && active !== held.idx) setHeld({ lesson: current.lesson, idx: active })
  const cinemaIdx = active >= 0 ? active : held.idx
  // What the cinema shows: the step of A / M, otherwise the learner's own switches.
  const showEn = stepView ? stepView.en : prefs.showText
  const showVi = stepView ? stepView.vi : prefs.showSub
  // Landscape (or a long sentence): shrink the text step by step until it fits in the space between the bars.
  const textRef = useRef<HTMLDivElement>(null)
  const [viewport, setViewport] = useState(0) // bumps when the window is resized or turned
  useEffect(() => {
    if (!cinema) return
    const on = () => setViewport((n) => n + 1)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [cinema])
  useLayoutEffect(() => {
    const el = textRef.current
    if (!el) return
    // Starts at the learner's text size (Aa) and shrinks until the text fits: a long sentence never overflows.
    let scale: number = TEXT_SIZES[prefs.textSize]
    el.style.setProperty('--cinema-scale', String(scale))
    while (el.scrollHeight > el.clientHeight + 1 && scale > 0.4) {
      scale = Math.round((scale - 0.05) * 100) / 100
      el.style.setProperty('--cinema-scale', String(scale))
    }
  }, [cinema, cinemaIdx, showEn, showVi, viewport, current.lesson, special, step, prefs.textSize])
  const cinemaSub = stepView ? (subLang ?? subLangs[0] ?? null) : subLang
  const cinemaSentence = cinemaIdx >= 0 ? sentences[cinemaIdx] : undefined
  // Chinese lessons: the sentence text is Hanzi, and a sentence may carry its Pinyin (the 拼 switch).
  const isZh = current.lesson.langId === 'zh'
  const hasPinyin = useMemo(() => sentences.some((s) => s.pinyin), [sentences])

  return (
    <div className="stack listen">
      <div className={`listen-prefs${barsFaded ? ' faded' : ''}`} role="group" aria-label={t.listen.prefsGroup}>
        <button className="btn chip icon-chip back-btn" aria-label={t.listen.back} title={t.listen.back} onClick={onBack}>
          <BackIcon />
        </button>
        {musicButton('btn chip icon-chip music-btn')}
        <button
          className="btn chip"
          aria-pressed={prefs.showText}
          aria-label={isZh ? t.listen.subHanzi : t.listen.subEnglish}
          title={isZh ? t.listen.subHanzi : t.listen.subEnglish}
          onClick={() => updatePrefs({ showText: !prefs.showText })}
        >
          {isZh ? '中' : 'EN'}
        </button>
        {hasPinyin && (
          <button
            className="btn chip"
            aria-pressed={prefs.showPinyin}
            aria-label={t.listen.subPinyin}
            title={t.listen.subPinyin}
            onClick={() => updatePrefs({ showPinyin: !prefs.showPinyin })}
          >
            拼
          </button>
        )}
        {subLangs.map((code) => {
          const on = prefs.showSub && subLang === code
          return (
            <button
              key={code}
              className="btn chip"
              aria-pressed={on}
              aria-label={t.listen.sub(t.listen.langLabel(code, subLabel(code)))}
              title={t.listen.sub(t.listen.langLabel(code, subLabel(code)))}
              onClick={() => updatePrefs(on ? { showSub: false } : { subLang: code, showSub: true })}
            >
              {subShort(code)}
            </button>
          )
        })}
        <button
          className="btn chip"
          aria-pressed={prefs.textSize > 0}
          aria-label={t.listen.textSize(t.listen.textSizeNames[prefs.textSize])}
          title={t.listen.textSize(t.listen.textSizeNames[prefs.textSize])}
          onClick={() => updatePrefs({ textSize: (prefs.textSize + 1) % TEXT_SIZES.length })}
        >
          Aa
        </button>
        <button className="btn chip icon-chip" aria-label={t.listen.cinema} title={t.listen.cinema} onClick={() => {
            setCinema(true)
            setExitShown((n) => n + 1)
          }}>
          <CinemaIcon />
        </button>
        <button
          className="theme-toggle"
          aria-label={theme === 'dark' ? t.top.themeToLight : t.top.themeToDark}
          title={theme === 'dark' ? t.listen.themeTitleToLight : t.listen.themeTitleToDark}
          onClick={onToggleTheme}
        >
          <span aria-hidden="true">{theme === 'dark' ? '☀️' : '🌕'}</span>
        </button>
        <div className="sleep-wrap">
          <button
            className="btn chip sleep-btn"
            data-menu="sleep"
            aria-pressed={sleep !== null}
            aria-haspopup="listbox"
            aria-expanded={sleepOpen}
            aria-label={sleep ? t.listen.sleepLeft(formatCountdown(sleepLeft)) : t.listen.sleep}
            title={t.listen.sleep}
            onClick={() => setSleepOpen((o) => !o)}
          >
            <ClockIcon />
            {sleep && <span className="sleep-left">{formatCountdown(sleepLeft)}</span>}
          </button>
          {sleepOpen && (
            <SleepMenu
              minutes={sleep?.minutes ?? null}
              onPick={(minutes) => {
                setSleep(minutes === null ? null : { minutes, endsAt: Date.now() + minutes * 60_000 })
                setSleepLeft(minutes === null ? 0 : minutes * 60_000)
                setSleepOpen(false)
              }}
              onClose={() => setSleepOpen(false)}
            />
          )}
        </div>
      </div>

      <div className="listen-head">
        <h2>{lesson.title}</h2>
        {queue.length > 1 && (
          <span className="muted">
            {t.listen.position(pos + 1, queue.length)}
          </span>
        )}
        <button className="btn icon writing-btn" aria-label={`${t.listen.writing}: ${lesson.title}`} title={t.listen.writing} onClick={() => onDictate(lesson)}>
          <PencilIcon />
        </button>
      </div>

      {queueError && (
        <p className="err" role="alert">
          {queueError}
        </p>
      )}

      {player.failed && (
        <p className="err" role="alert">
          {t.listen.audioFailed}{' '}
          <button className="btn" onClick={player.retry}>
            {t.listen.retry}
          </button>
        </p>
      )}

      {cinema && (
        <div
          className="cinema"
          role="dialog"
          aria-modal="true"
          aria-label={t.listen.cinema}
          onClick={() => setExitShown((n) => n + 1)}
          // A second way out, in case the close button is hidden: two quick taps on the text area (not on a button).
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('button, input')) return
            const now = Date.now()
            if (now - cinemaTap.current < DOUBLE_TAP_MS) {
              cinemaTap.current = 0
              leaveCinema()
            } else cinemaTap.current = now
          }}
        >
          <div className={`cinema-top${exitVisible ? ' shown' : ''}`} inert={!exitVisible}>
            {musicButton('cinema-music')}
              <button
              className="btn chip"
              aria-pressed={showEn}
              aria-label={isZh ? t.listen.subHanzi : t.listen.subEnglish}
              title={isZh ? t.listen.subHanzi : t.listen.subEnglish}
              disabled={special !== 'none'}
              onClick={() => updatePrefs({ showText: !prefs.showText })}
            >
              {isZh ? '中' : 'EN'}
            </button>
            {hasPinyin && (
              <button
                className="btn chip"
                aria-pressed={prefs.showPinyin}
                aria-label={t.listen.subPinyin}
                title={t.listen.subPinyin}
                onClick={() => updatePrefs({ showPinyin: !prefs.showPinyin })}
              >
                拼
              </button>
            )}
            {subLangs.map((code) => {
              const on = showVi && cinemaSub === code
              return (
                <button
                  key={code}
                  className="btn chip"
                  aria-pressed={on}
                  aria-label={t.listen.sub(t.listen.langLabel(code, subLabel(code)))}
                  title={t.listen.sub(t.listen.langLabel(code, subLabel(code)))}
                  disabled={special !== 'none'}
                  onClick={() => updatePrefs(on ? { showSub: false } : { subLang: code, showSub: true })}
                >
                  {subShort(code)}
                </button>
              )
            })}
            {(['F', 'A', 'M'] as const).map((kind) => (
              <button
                key={kind}
                className="btn chip"
                aria-pressed={special === kind}
                aria-label={t.listen.special[kind]}
                title={t.listen.special[kind]}
                onClick={() => pickSpecial(kind)}
              >
                {kind}
              </button>
            ))}
            <button className="cinema-exit" aria-label={t.listen.cinemaExit} title={t.listen.cinemaExit} onClick={leaveCinema}>
              <CloseIcon />
            </button>
          </div>
          {caption && (
            <div className="cinema-caption" key={`${caption.mode}${caption.step}`} role="status">
              {caption.title && <p className="cinema-caption-lesson">{caption.title}</p>}
              {caption.mode !== 'none' && <p className="cinema-caption-title">{t.listen.method}</p>}
              {caption.mode !== 'none' && <p className="cinema-caption-step">{t.listen.methodStep[stepKind(caption.mode, caption.step)]}</p>}
              {caption.mode !== 'none' && (
              <p className="cinema-caption-count">
                {caption.mode} · {t.listen.methodCount(caption.step + 1, lastStep(caption.mode) + 1)}
              </p>
              )}
            </div>
          )}
          <div className={`cinema-text${!showEn && showVi ? ' vi-only' : ''}`} ref={textRef}>
            {cinemaSentence && showEn && <p className="cinema-en" lang={isZh ? 'zh-CN' : undefined}>{cinemaSentence.text}</p>}
            {cinemaSentence && showEn && prefs.showPinyin && cinemaSentence.pinyin && <p className="cinema-py" lang="zh-Latn-pinyin">{cinemaSentence.pinyin}</p>}
            {cinemaSentence && showVi && subText(cinemaSentence, cinemaSub) && <p className="cinema-sub">{subText(cinemaSentence, cinemaSub)}</p>}
          </div>
          {!(showEn || (showVi && cinemaSub)) && (
            // Centred on the whole phone (not on the space between the bars), which fade away while it turns.
            <div className="cinema-logo-wrap" aria-hidden="true">
              <div className={`cinema-logo${playing ? '' : ' paused'}`}>
                <FamLogo variant="disc" height={168} />
              </div>
            </div>
          )}
        </div>
      )}

      <ol className="sentence-list" ref={listRef} style={{ '--ts-pick': TEXT_SIZES[prefs.textSize] } as CSSProperties}>
        {sentences.map((s, i) => (
          <SentenceRow
            key={s.id}
            index={i}
            sentence={s}
            active={i === active}
            played={active >= 0 && i < active}
            showText={prefs.showText}
            zh={isZh}
            showPinyin={prefs.showPinyin}
            sub={subText(s, subLang)}
            showSub={prefs.showSub}
            revealed={revealed.has(i)}
            onPlay={playSentence}
            onToggleReveal={toggleReveal}
          />
        ))}
      </ol>

      {showJump && active >= 0 && (
        <button className={`btn primary jump-btn${barsFaded ? ' faded' : ''}`} aria-label={t.listen.jump} title={t.listen.jump} onClick={backToActive}>
          <LocateIcon />
        </button>
      )}

      <div
        ref={barRef}
        className={`listen-bar${cinema ? ' over-cinema' : ''}${barsFaded ? ' faded' : ''}`}
        role="group"
        aria-label={t.listen.controls}
        onClick={() => cinema && setExitShown((n) => n + 1)}
      >
        {speedOpen && (
          <SpeedMenu
            rate={prefs.rate}
            onPick={(rate) => {
              updatePrefs({ rate })
              setSpeedOpen(false)
            }}
            onClose={() => setSpeedOpen(false)}
          />
        )}
        {shadowOpen && (
          <SpeedMenu
            rate={prefs.shadowFactor}
            values={SHADOW_FACTORS}
            label={t.listen.shadowFactor}
            menuId="shadow"
            end
            onPick={(factor) => {
              updatePrefs({ shadowFactor: factor })
              setShadowOpen(false)
            }}
            onClose={() => setShadowOpen(false)}
          />
        )}
        {shadow && (
          <div className={`shadow-strip${waiting ? ' waiting' : ''}`} role="status">
            <MicIcon />
            {waiting ? (
              <>
                <span>{t.listen.shadowSay}</span>
                <i key={waiting.at} style={{ animationDuration: `${waiting.ms}ms` }} />
              </>
            ) : (
              <span className="muted">{t.listen.shadow}</span>
            )}
          </div>
        )}
        <div className="listen-seekrow">
          <div className="seek-side">
            <button
              className="speed-btn"
              data-menu="speed"
              aria-haspopup="listbox"
              aria-expanded={speedOpen}
              aria-label={t.listen.speedAria(formatRate(prefs.rate))}
              title={t.listen.speed}
              onClick={() => {
                setShadowOpen(false)
                setSpeedOpen((o) => !o)
              }}
            >
              {formatRate(prefs.rate)}
            </button>
            <ControlButton small label={t.listen.mode(t.mode[mode])} pressed={mode !== 'off'} onClick={cycleMode}>
              {mode === 'shuffle' ? <ShuffleIcon /> : <RepeatIcon one={mode === 'one'} />}
            </ControlButton>
          </div>
          <input
            className="seek"
            type="range"
            min={0}
            max={total || 1}
            step={0.1}
            value={Math.min(time, total || 1)}
            aria-label={t.listen.seek}
            aria-valuetext={t.listen.seekValue(formatDuration(time), formatDuration(total))}
            // Only shows the position: it cannot be dragged (jump with the sentences and the 5 s buttons).
            readOnly
            tabIndex={-1}
            onChange={() => {}}
          />
          <div className="seek-side end shadow-side">
            <button
              className="speed-btn"
              data-menu="shadow"
              aria-haspopup="listbox"
              aria-expanded={shadow && shadowOpen}
              disabled={!shadow}
              aria-label={t.listen.shadowFactorAria(formatRate(prefs.shadowFactor))}
              title={t.listen.shadowFactor}
              onClick={() => {
                setSpeedOpen(false)
                setShadowOpen((o) => !o)
              }}
            >
              {formatRate(prefs.shadowFactor)}
            </button>
            <ControlButton
              small
              label={t.listen.shadow}
              pressed={shadow}
              onClick={() => {
                setShadow(!shadow)
                setShadowOpen(false)
                userMoved()
              }}
            >
              <MicIcon />
            </ControlButton>
          </div>
        </div>
        <div className="listen-controls">
          {/* With a list the previous / next buttons move between lessons, otherwise between sentences. */}
          {queue.length > 1 ? (
            <ControlButton label={t.listen.prevLesson} disabled={!canStep(-1)} onClick={() => queueHandlers.current.goStep(-1)}>
              <Icon d="M6 5h2v14H6zM20 5v14L9 12z" />
            </ControlButton>
          ) : (
            <ControlButton label={t.listen.prevSentence} onClick={goPrevious}>
              <Icon d="M6 5h2v14H6zM20 5v14L9 12z" />
            </ControlButton>
          )}
          <ControlButton label={t.listen.back5} onClick={() => skip(-5)}>
            <SkipIcon forward={false} />
          </ControlButton>
          <ControlButton label={shownPlaying ? t.listen.pause : t.listen.play} big onClick={toggle}>
            {shownPlaying ? <Icon d="M7 5h4v14H7zM13 5h4v14h-4z" /> : <Icon d="M8 5v14l11-7z" />}
          </ControlButton>
          <ControlButton label={t.listen.fwd5} onClick={() => skip(5)}>
            <SkipIcon forward />
          </ControlButton>
          {queue.length > 1 ? (
            <ControlButton label={t.listen.nextLesson} disabled={!canStep(1)} onClick={() => queueHandlers.current.goStep(1)}>
              <Icon d="M16 5h2v14h-2zM4 5v14l11-7z" />
            </ControlButton>
          ) : (
            <ControlButton label={t.listen.nextSentence} onClick={goNext}>
              <Icon d="M16 5h2v14h-2zM4 5v14l11-7z" />
            </ControlButton>
          )}
        </div>
      </div>
    </div>
  )
}

function Icon({ d }: { d: string }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

function ControlButton({
  label,
  big,
  small,
  pressed,
  disabled,
  onClick,
  children,
}: {
  label: string
  big?: boolean
  /** A smaller button for the modes beside the speed (shuffle, repeat). */
  small?: boolean
  /** A toggle (shuffle, repeat): shown in the accent colour while on. */
  pressed?: boolean
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      className={`ctl${big ? ' big' : ''}${small ? ' small' : ''}`}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

function MusicIcon() {
  return (
    <LineIcon>
      <path d="M9 18V6l11-2v12" />
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="17.5" cy="16" r="2.5" />
    </LineIcon>
  )
}

function CinemaIcon() {
  return (
    <LineIcon>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M7 9h10M7 15h6" />
    </LineIcon>
  )
}

function CloseIcon() {
  return (
    <LineIcon>
      <path d="M6 6l12 12M18 6L6 18" />
    </LineIcon>
  )
}

/** Icons of the player controls. */
function ClockIcon() {
  return (
    <LineIcon>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </LineIcon>
  )
}

/** Microphone: shadow mode ("nói theo"). */
function MicIcon() {
  return (
    <LineIcon>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </LineIcon>
  )
}

/** "Back to the sentence being played". */
function LocateIcon() {
  return (
    <LineIcon>
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="2" />
      <path d="M12 1v4M12 19v4M1 12h4M19 12h4" />
    </LineIcon>
  )
}

function ShuffleIcon() {
  return (
    <LineIcon>
      <path d="M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.7-1.1 2-1.7 3.3-1.7H22" />
      <path d="m18 2 4 4-4 4" />
      <path d="M2 6h1.9c1.5 0 2.9.9 3.6 2.2" />
      <path d="M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8" />
      <path d="m18 14 4 4-4 4" />
    </LineIcon>
  )
}

function RepeatIcon({ one }: { one: boolean }) {
  return (
    <LineIcon>
      <path d="m17 2 4 4-4 4" />
      <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
      <path d="m7 22-4-4 4-4" />
      <path d="M21 13v1a4 4 0 0 1-4 4H3" />
      {one && <path d="M11 10h1v4" />}
    </LineIcon>
  )
}

function SkipIcon({ forward }: { forward: boolean }) {
  return (
    <LineIcon>
      {forward ? (
        <>
          <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
          <path d="M21 3v5h-5" />
        </>
      ) : (
        <>
          <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
          <path d="M3 3v5h5" />
        </>
      )}
      <text x="12" y="15.5" fontSize="8" fontWeight="700" textAnchor="middle" fill="currentColor" stroke="none">
        5
      </text>
    </LineIcon>
  )
}

const SentenceRow = memo(function SentenceRow({
  index,
  sentence,
  active,
  played,
  showText,
  zh,
  showPinyin,
  sub,
  showSub,
  revealed,
  onPlay,
  onToggleReveal,
}: {
  index: number
  sentence: TimedSentence
  active: boolean
  /** An earlier sentence than the one being played: shown a little paler. */
  played: boolean
  showText: boolean
  /** A Chinese lesson: the text is Hanzi (shown large) and the sentence may carry Pinyin. */
  zh: boolean
  showPinyin: boolean
  /** The translated subtitle in the language in use, if this sentence has one. */
  sub: string | undefined
  showSub: boolean
  /** The learner revealed this sentence with the eye button (shows English and the translation). */
  revealed: boolean
  onPlay: (index: number) => void
  onToggleReveal: (index: number) => void
}) {
  const { m: t } = useLang()
  const text = showText || revealed
  const translated = showSub || revealed
  // The eye only matters when something of this sentence is hidden by the switches.
  const pinyin = zh && (showPinyin || revealed) ? sentence.pinyin : undefined
  const canReveal = !showText || (!showSub && !!sub) || (zh && !showPinyin && !!sentence.pinyin)
  return (
    <li className={`sentence-row${active ? ' active' : ''}${played ? ' played' : ''}`} data-active={active} aria-current={active ? 'true' : undefined}>
      <button className="replay" aria-label={t.listen.playSentence(index + 1)} title={t.listen.playSentenceTitle} onClick={() => onPlay(index)}>
        ↺
      </button>
      <button className={`sentence-text${!text && !pinyin && translated && sub ? ' sub-only' : ''}`} onClick={() => onPlay(index)} tabIndex={-1}>
        {text && <span className={zh ? 'en zh' : 'en'} lang={zh ? 'zh-CN' : undefined}>{sentence.text}</span>}
        {pinyin && <span className="py">{pinyin}</span>}
        {translated && sub && <span className="vi">{sub}</span>}
        {/* The "Câu n" label only stands in when no text, no Pinyin and no subtitle is shown. */}
        {!text && !pinyin && !(translated && sub) && <span className="en muted">{t.listen.sentenceN(index + 1)}</span>}
      </button>
      {canReveal && (
        <button
          className="eye"
          aria-label={t.listen.reveal(revealed, index + 1)}
          aria-pressed={revealed}
          title={t.listen.revealTitle(revealed)}
          onClick={() => onToggleReveal(index)}
        >
          <EyeIcon off={revealed} />
        </button>
      )}
    </li>
  )
})

function EyeIcon({ off }: { off: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      {off && <path d="M4 4l16 16" />}
    </svg>
  )
}

/** The list of speeds: tap one to pick it; a tap outside or Escape closes it. */
function SpeedMenu({
  rate,
  onPick,
  onClose,
  values = SPEEDS,
  label,
  menuId = 'speed',
  end = false,
}: {
  rate: number
  onPick: (rate: number) => void
  onClose: () => void
  /** The choices (default: the playback speeds). */
  values?: readonly number[]
  label?: string
  /** Matches the `data-menu` of the button that opens it, so a press on that button is not a "click outside". */
  menuId?: string
  /** Open against the right edge (for a button on the right). */
  end?: boolean
}) {
  const { m: t } = useLang()
  const ref = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })
  useEffect(() => {
    const onDown = (e: Event) => {
      const target = e.target as HTMLElement
      if (!ref.current?.contains(target) && !target.closest?.(`[data-menu="${menuId}"]`)) closeRef.current()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current()
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    const menu = ref.current
    const on = menu?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (menu && on) menu.scrollTop = on.offsetTop - menu.clientHeight / 2 + on.clientHeight / 2 // only the list scrolls, not the page
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [menuId])
  return (
    <div className={`speed-menu${end ? ' end' : ''}`} role="listbox" aria-label={label ?? t.listen.speed} ref={ref}>
      {[...values].reverse().map((r) => (
        <button key={r} role="option" aria-selected={r === rate} className={r === rate ? 'on' : ''} onClick={() => onPick(r)}>
          {formatRate(r)}
        </button>
      ))}
    </div>
  )
}

/** The sleep timer choices: off, or listen for 5 / 10 / 15… more minutes. */
function SleepMenu({ minutes, onPick, onClose }: { minutes: number | null; onPick: (minutes: number | null) => void; onClose: () => void }) {
  const { m: t } = useLang()
  const ref = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })
  useEffect(() => {
    const onDown = (e: Event) => {
      const target = e.target as HTMLElement
      if (!ref.current?.contains(target) && !target.closest?.('[data-menu="sleep"]')) closeRef.current()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current()
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [])
  return (
    <div className="sleep-menu" role="listbox" aria-label={t.listen.sleep} ref={ref}>
      <button role="option" aria-selected={minutes === null} className={minutes === null ? 'on' : ''} onClick={() => onPick(null)}>
        {t.listen.sleepOff}
      </button>
      {SLEEP_MINUTES.map((min) => (
        <button key={min} role="option" aria-selected={min === minutes} className={min === minutes ? 'on' : ''} onClick={() => onPick(min)}>
          {t.listen.minutes(min)}
        </button>
      ))}
    </div>
  )
}
