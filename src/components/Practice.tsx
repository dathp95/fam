import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { useLang } from '../hooks/useLang.ts'
import { useSegmentPlayer } from '../hooks/useSegmentPlayer.ts'
import { useVisualViewport } from '../hooks/useVisualViewport.ts'
import { HINT_PENALTY, maskHint, scoreAnswer, type ScoreResult } from '../lib/diff.ts'
import { getLanguage } from '../lib/languages.ts'
import {
  applyCheck,
  applySkip,
  EMPTY_TALLY,
  scoreVerdict,
  speedLabel,
  toggleSpeed,
  type Speed,
  type Tally,
} from '../lib/practice.ts'
import { createAltTap, createModifierTap, SHORTCUT_LABEL } from '../lib/altTap.ts'
import type { Progress } from '../lib/progress.ts'
import { speak, stopSpeaking } from '../lib/tts.ts'
import type { Lesson, PlaybackSource } from '../lib/types.ts'
import { ArrowRightIcon, CheckAllIcon, CheckIcon, LightbulbIcon, PlayIcon, PlayingIcon, SkipNextIcon, SpeakerIcon, SubtitleIcon, UndoIcon } from './icons.tsx'
import { ProgressStats } from './ProgressStats.tsx'

interface Props {
  lesson: Lesson
  /** Stored file (media lessons), resolved URL (static lessons), or null for the TTS sample. */
  source: PlaybackSource
  /** XP, level and streak, shown in the "⋯" menu (live: it grows while you answer). */
  progress: Progress
  /** Called once per sentence, for the first checked attempt only. */
  onAnswered: (xp: number) => void
  onFinish: (scores: number[], gained: number) => void
  onQuit: () => void
  /** Dictation from the listening list: the XP comes at the end of the lesson, so none is shown per sentence. */
  plain?: boolean
  /** The sentence to start at, and the scores before it (continuing an unfinished dictation). */
  startAt?: number
  startScores?: number[]
  /** Called with the scores so far each time the learner moves on to the next sentence. */
  onSave?: (scores: number[]) => void
  /** Start the lesson again from the first sentence (offered when it was continued). */
  onRestart?: () => void
}

/** The attempt that is on screen: its result and the XP it earned (0 for a retry). */
interface Shown {
  res: ScoreResult
  xp: number
}

const NO_SCORES: number[] = []

export function Practice({
  lesson,
  source,
  progress,
  onAnswered,
  onFinish,
  onQuit,
  plain = false,
  startAt = 0,
  startScores = NO_SCORES,
  onSave,
  onRestart,
}: Props) {
  const { m } = useLang()
  const lang = getLanguage(lesson.langId)
  const player = useSegmentPlayer(source)
  /** The device voice is reading the sentence (lessons without audio). */
  const [speaking, setSpeaking] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const viewport = useVisualViewport()

  const [i, setI] = useState(startAt)
  const [answer, setAnswer] = useState('')
  const [hints, setHints] = useState(0)
  const [msg, setMsg] = useState('')
  const [shown, setShown] = useState<Shown | null>(null)
  const [tally, setTally] = useState<Tally>(() => (startScores.length ? { scores: [...startScores], gained: 0 } : EMPTY_TALLY))
  /** The current sentence already has a score (its first attempt was checked). */
  const [counted, setCounted] = useState(false)
  /** "Bỏ qua" was pressed: the sentence (and its subtitle) is shown and "Tiếp" goes on. */
  const [skipped, setSkipped] = useState(false)
  const [speed, setSpeed] = useState<Speed>(1)
  const [menuOpen, setMenuOpen] = useState(false)
  /** The sentences already done (English) are listed in the empty space. Never the sentence being typed. */
  const [showDone, setShowDone] = useState(false)
  const enListRef = useRef<HTMLDivElement>(null)

  const n = lesson.sentences.length
  const sentence = lesson.sentences[i]
  const ref = lang.tokenize(sentence.text)
  const checked = shown !== null
  /** The sentence is answered or skipped: the typing box gives way to the result. */
  const done = checked || skipped
  const playing = lesson.kind === 'tts' ? speaking : player.playing

  function stopAll() {
    player.stop()
    stopSpeaking()
    setSpeaking(false)
  }

  // Stop any playback when leaving the screen.
  useEffect(() => stopAll, []) // stopAll only uses stable callbacks

  // Keep the (possibly hidden) textarea focused in both states: the on-screen keyboard then stays open
  // after "Kiểm tra" and the button row never moves.
  useEffect(() => {
    inputRef.current?.focus()
  }, [i, done, hints])

  // Grow the textarea with its content (it has a max-height in CSS).
  useLayoutEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + (el.offsetHeight - el.clientHeight)}px`
  }, [answer, done])

  function play(rate: number) {
    if (lesson.kind === 'tts') {
      setSpeaking(true)
      if (!speak(sentence.text, lang.tts, rate, () => setSpeaking(false))) {
        setSpeaking(false)
        setMsg(m.practice.noSpeech)
      }
    } else {
      const s = lesson.sentences[i]
      player.play(s.start, s.end, rate)
    }
  }

  /** Play the current sentence at the chosen speed (▶, "Nghe lại" and the shortcut). */
  const replay = () => {
    play(speed)
    inputRef.current?.focus()
  }

  function check() {
    const user = lang.tokenize(answer)
    if (!user.length) {
      setMsg(m.practice.typeFirst)
      return
    }
    const res = scoreAnswer(ref, user, hints)
    const applied = applyCheck(tally, counted, res)
    setTally(applied.tally)
    if (!counted) {
      setCounted(true)
      onAnswered(applied.xp) // only the first attempt earns XP
    }
    setShown({ res, xp: applied.xp })
    setMsg('')
    play(1) // let the learner hear the correct sentence right after checking
  }

  /** "Làm lại": back to typing for the same sentence; scores and XP stay as they were. */
  function retry() {
    stopAll()
    setShown(null)
    setSkipped(false)
    setAnswer('')
    setMsg('')
  }

  function advance(t: Tally) {
    stopAll()
    if (i + 1 < n) {
      onSave?.(t.scores)
      setI(i + 1)
      setShown(null)
      setSkipped(false)
      setHints(0)
      setAnswer('')
      setMsg('')
      setCounted(false)
    } else {
      inputRef.current?.blur() // close the keyboard before leaving this screen
      onFinish(t.scores, t.gained)
    }
  }

  const next = () => advance(tally)

  /** "Bỏ qua": score 0 and no XP (unless the sentence was already scored); show the sentence, then "Tiếp" moves on. */
  function skip() {
    setTally(applySkip(tally, counted))
    setCounted(true)
    setSkipped(true)
    setMsg('')
    play(1) // hear it while reading it
  }

  // Keyboard shortcut for "Nghe lại" (works before and after checking).
  const playRef = useRef(play)
  const replayRef = useRef(replay)
  useEffect(() => {
    playRef.current = play
    replayRef.current = replay
  })
  // On a computer, tapping Alt on its own plays the sentence again (one shortcut for everyone).
  useEffect(() => {
    const tap = createAltTap()
    const onDown = (e: KeyboardEvent) => tap.down(e)
    const onUp = (e: KeyboardEvent) => {
      if (!tap.up(e)) return
      e.preventDefault() // keeps the browser from moving focus to its menu bar
      replayRef.current()
    }
    const cancel = () => tap.cancel()
    document.addEventListener('keydown', onDown)
    document.addEventListener('keyup', onUp)
    document.addEventListener('pointerdown', cancel)
    window.addEventListener('blur', cancel)
    return () => {
      document.removeEventListener('keydown', onDown)
      document.removeEventListener('keyup', onUp)
      document.removeEventListener('pointerdown', cancel)
      window.removeEventListener('blur', cancel)
    }
  }, [])

  // Auto-play each new sentence after "Tiếp" (not on the very first one: the
  // browser may block audio before any interaction, and StrictMode re-runs effects).
  const playedIndex = useRef(startAt)
  useEffect(() => {
    if (playedIndex.current === i) return
    playedIndex.current = i
    playRef.current(1)
  }, [i])

  // Enter moves on once a sentence has been checked.
  const nextRef = useRef(next)
  useEffect(() => {
    nextRef.current = next
  })
  useEffect(() => {
    if (!done) return
    // The Enter that triggered "Kiểm tra" is still bubbling to `document` when React flushes
    // this effect; ignore any key event that started before the listener was armed.
    const armedAt = performance.now()
    const onKey = (e: KeyboardEvent) => {
      if (e.timeStamp < armedAt) return
      if (e.key !== 'Enter' || e.repeat) return
      if (e.target instanceof HTMLButtonElement) return // let the focused button handle it
      e.preventDefault()
      nextRef.current()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [done])

  // Tapping Shift on its own = the left button ("Bỏ qua" before the check, "Làm lại" after it);
  // tapping Ctrl on its own = "Tiếp" (only once the sentence is checked).
  const doneRef = useRef(done)
  useEffect(() => {
    doneRef.current = done
  })
  const shiftActionRef = useRef(done ? retry : skip)
  useEffect(() => {
    shiftActionRef.current = done ? retry : skip
  })
  useEffect(() => {
    const armedAt = performance.now()
    const shift = createModifierTap('Shift')
    const ctrl = createModifierTap('Control')
    const onDown = (e: KeyboardEvent) => {
      shift.down(e)
      ctrl.down(e)
    }
    const onUp = (e: KeyboardEvent) => {
      if (e.timeStamp < armedAt) return
      if (shift.up(e)) {
        e.preventDefault()
        shiftActionRef.current()
      } else if (ctrl.up(e) && doneRef.current) {
        e.preventDefault()
        nextRef.current()
      }
    }
    const cancel = () => {
      shift.cancel()
      ctrl.cancel()
    }
    document.addEventListener('keydown', onDown)
    document.addEventListener('keyup', onUp)
    document.addEventListener('pointerdown', cancel)
    window.addEventListener('blur', cancel)
    return () => {
      document.removeEventListener('keydown', onDown)
      document.removeEventListener('keyup', onUp)
      document.removeEventListener('pointerdown', cancel)
      window.removeEventListener('blur', cancel)
    }
  }, [])

  // The "⋯" menu (progress summary) closes with Escape.
  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setMenuOpen(false)
      menuButtonRef.current?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [menuOpen])

  // The list of finished sentences stays scrolled to the newest one.
  useLayoutEffect(() => {
    const el = enListRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [i, showDone, shown])

  const hintLabel = m.practice.hint(HINT_PENALTY)
  const shortcutHint = m.practice.shortcut(SHORTCUT_LABEL)
  const style = viewport
    ? ({ '--vvh': `${viewport.height}px`, '--vv-top': `${viewport.top}px` } as CSSProperties)
    : undefined
  const verdict = shown ? scoreVerdict(shown.res.score) : null
  const last = i + 1 >= n

  /** The score and the word-by-word comparison, shown in the empty space above the controls. */
  const resultEl =
    shown && verdict ? (
    <div
      className="practice-result"
      role="group"
      aria-label={plain ? m.practice.resultAria(shown.res.score) : m.practice.resultAriaXp(shown.res.score, shown.xp)}
    >
      <div className={`practice-score${verdict.pass ? '' : ' low'}`}>
        <b>{shown.res.score}</b>
        <span>
          {verdict.pass ? m.practice.pass : m.practice.fail}
          {!plain && (
            <>
              {' '}
              · <strong>+{shown.xp} XP</strong>
            </>
          )}
        </span>
      </div>
      <div className="diff" aria-label={m.practice.compare}>
        {shown.res.ops.map(([kind, word], k) => (
          <span key={k} className={`w ${kind}`}>
            {word}
          </span>
        ))}
      </div>
    </div>
    ) : showDone && i > 0 ? (
      <div ref={enListRef} className="practice-en-list" role="list" aria-label={m.practice.previousEn}>
        {lesson.sentences.slice(0, i).map((s, k) => (
          <p key={k} role="listitem" className={k === i - 1 ? 'last' : undefined}>
            {s.text}
          </p>
        ))}
      </div>
    ) : null

  return (
    <div className={`practice${viewport?.keyboard ? ' practice--kb' : ''}`} style={style}>
      <header className="practice-top">
        <button
          className="icon-btn"
          aria-label={m.practice.quit}
          onClick={() => {
            stopAll()
            inputRef.current?.blur()
            onQuit()
          }}
        >
          ✕
        </button>
        <span className="practice-title">{lesson.title}</span>
        <span className="practice-count" aria-label={m.practice.count(i + 1, n)}>
          {i + 1} / {n}
        </span>
        <button
          ref={menuButtonRef}
          className="icon-btn"
          aria-label={m.practice.progress}
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((o) => !o)}
        >
          ⋯
        </button>
        {menuOpen && (
          <>
            <div className="practice-backdrop" onClick={() => setMenuOpen(false)} />
            <div className="practice-menu" role="dialog" aria-label={m.practice.progressDialog}>
              <ProgressStats progress={progress} />
              {onRestart && (
                <button
                  className="btn"
                  onClick={() => {
                    stopAll()
                    setMenuOpen(false)
                    onRestart()
                  }}
                >
                  {m.practice.restart}
                </button>
              )}
            </div>
          </>
        )}
      </header>
      <div className="prog" role="progressbar" aria-valuemin={0} aria-valuemax={n} aria-valuenow={i}>
        <i style={{ width: `${(i / n) * 100}%` }} />
      </div>

      {/* The empty space above the controls: the score and the word-by-word comparison appear here. */}
      <div className="practice-stage">{resultEl}</div>

      {/* Pressing a button must not take focus from the textarea (that would close the keyboard). */}
      <div
        className="practice-bottom"
        onPointerDown={(e) => {
          if (e.target instanceof Element && e.target.closest('button')) e.preventDefault()
        }}
      >
        <div className="practice-controls">
          <button className="btn primary play-btn" onClick={replay} aria-label={playing ? m.practice.playing : m.practice.play} title={shortcutHint}>
            {playing ? <PlayingIcon /> : <PlayIcon />}
          </button>
          <button
            className="btn speed"
            onClick={() => {
              setSpeed(toggleSpeed)
              inputRef.current?.focus()
            }}
            aria-label={m.practice.speedAria(speedLabel(speed))}
          >
            {speedLabel(speed)}
          </button>
          <button
            className="btn hint-btn icon sub-btn"
            onClick={() => setShowDone((on) => !on)}
            aria-pressed={showDone}
            aria-label={m.practice.previousEn}
            title={m.practice.previousEn}
          >
            <SubtitleIcon />
          </button>
          <button
            className="btn hint-btn icon"
            onClick={() => setHints((h) => h + 1)}
            disabled={done || hints >= ref.length}
            aria-label={hintLabel}
            title={hintLabel}
          >
            <LightbulbIcon />
          </button>
        </div>
        {hints > 0 && !done && (
          <p className="hint" aria-live="polite">
            {maskHint(ref, hints)}
          </p>
        )}

        {/* The textarea always stays mounted; once checked it is only visually hidden. */}
        <textarea
          ref={inputRef}
          className={done ? 'is-hidden' : undefined}
          rows={2}
          aria-label={m.practice.inputLabel}
          placeholder={m.practice.inputPlaceholder}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="done"
          value={answer}
          onChange={(e) => {
            if (!done) setAnswer(e.target.value)
          }}
          onKeyDown={(e) => {
            if (done) return // Enter then moves on (see the document listener above)
            // Enter checks, Shift+Enter inserts a newline.
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              check()
            }
          }}
        />
        {done && (
          <div className="practice-reveal" role="group" aria-label={m.practice.revealGroup}>
            <b>{sentence.text}</b>
            {'subs' in sentence && sentence.subs && Object.values(sentence.subs).map((s, k) => <span key={k}>{s}</span>)}
          </div>
        )}
        {msg && (
          <p className="status" role="status">
            {msg}
          </p>
        )}

        {/* One button row for both states: same buttons, same place; only the labels and actions change. */}
        <div className="practice-buttons">
          <button className="btn icon" onClick={done ? retry : skip} aria-label={done ? m.practice.retry : m.practice.skip} title={`${done ? m.practice.retry : m.practice.skipTitle} (Shift)`}>
            {done ? <UndoIcon /> : <SkipNextIcon />}
          </button>
          <button className="btn icon" onClick={replay} title={shortcutHint} aria-label={playing ? m.practice.playing : m.practice.replay}>
            {playing ? <PlayingIcon /> : <SpeakerIcon />}
          </button>
          <button
            className="btn primary icon"
            onClick={done ? next : check}
            aria-label={done ? (last ? m.practice.finish : m.practice.next) : m.practice.check}
            title={done ? `${last ? m.practice.finish : m.practice.next} (Ctrl / Enter)` : m.practice.check}
          >
            {done ? last ? <CheckAllIcon /> : <ArrowRightIcon /> : <CheckIcon />}
          </button>
        </div>
      </div>
    </div>
  )
}
