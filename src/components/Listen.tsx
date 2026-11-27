import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useListenPlayer } from '../hooks/useListenPlayer.ts'
import {
  activeSentenceIndex,
  formatDuration,
  formatSpeed,
  loadListenPrefs,
  nextSentenceStart,
  previousSentenceStart,
  reachedEnd,
  saveListenPrefs,
  SPEEDS,
  type ListenPrefs,
} from '../lib/listen.ts'
import { availableSubLangs, subLabel, subText } from '../lib/subtitles.ts'
import type { Lesson, PlaybackSource, TimedSentence } from '../lib/types.ts'

interface Props {
  lesson: Lesson
  source: PlaybackSource
  /** Where to continue from (seconds); 0 starts at the beginning. */
  startAt: number
  /** Playback reached the end of the last sentence: counts as one listen. */
  onFinished: () => void
  /** Where the learner is (seconds); saved so the lesson can be continued. */
  onPosition: (seconds: number) => void
  onBack: () => void
}

/** After the learner scrolls by hand, auto-scroll stays off for this long. */
const MANUAL_SCROLL_PAUSE_MS = 3000

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

export function Listen({ lesson, source, startAt, onFinished, onPosition, onBack }: Props) {
  const sentences: TimedSentence[] = useMemo(() => (lesson.kind === 'tts' ? [] : lesson.sentences), [lesson])
  const [prefs, setPrefs] = useState<ListenPrefs>(loadListenPrefs)
  const [speedOpen, setSpeedOpen] = useState(false)
  const [showJump, setShowJump] = useState(false)
  /** Sentences whose text the learner revealed with the eye button while subtitles are off. */
  const [revealed, setRevealed] = useState<ReadonlySet<number>>(new Set())

  // A listen is counted once per pass: it re-arms when the learner goes back before the last sentence.
  const finished = useRef(false)
  const save = useCallback(
    (seconds: number) => {
      if (!finished.current) onPosition(seconds)
    },
    [onPosition],
  )
  const player = useListenPlayer(source, { rate: prefs.rate, startAt, onSave: save })
  const { time, duration, playing } = player

  const active = useMemo(() => activeSentenceIndex(sentences, time), [sentences, time])
  // Translation languages this lesson has; the learner's preferred one is used when it is among them.
  const subLangs = useMemo(() => availableSubLangs(sentences), [sentences])
  const subLang = subLangs.includes(prefs.subLang) ? prefs.subLang : null

  useEffect(() => {
    if (reachedEnd(sentences, time, duration)) {
      if (!finished.current) {
        finished.current = true
        onFinished()
      }
    } else if (finished.current && sentences.length > 0 && time < sentences[sentences.length - 1].start) {
      finished.current = false
    }
  }, [sentences, time, duration, onFinished])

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

  const playSentence = useCallback((i: number) => player.playFrom(sentences[i].start), [player, sentences])
  const goPrevious = () => player.playFrom(previousSentenceStart(sentences, time))
  const goNext = () => {
    const to = nextSentenceStart(sentences, time)
    if (to !== null) player.playFrom(to)
  }

  // Latest handlers for the keyboard and lock-screen callbacks, which are registered only once.
  const latest = useRef({ toggle: player.toggle, skip: player.skip, goPrevious, goNext })
  useEffect(() => {
    latest.current = { toggle: player.toggle, skip: player.skip, goPrevious, goNext }
  })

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
      ms.setActionHandler('previoustrack', () => latest.current.goPrevious())
      ms.setActionHandler('nexttrack', () => latest.current.goNext())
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

  const total = duration || (lesson.kind === 'tts' ? 0 : lesson.duration)

  return (
    <div className="stack listen">
      <div className="listen-head">
        <button className="btn" onClick={onBack}>
          ← Về danh sách
        </button>
        <h2>{lesson.title}</h2>
      </div>

      <div className="listen-prefs" role="group" aria-label="Phụ đề">
        <button className="btn chip" aria-pressed={prefs.showText} onClick={() => updatePrefs({ showText: !prefs.showText })}>
          Phụ đề English
        </button>
        {subLangs.map((code) => {
          const on = prefs.showSub && subLang === code
          return (
            <button
              key={code}
              className="btn chip"
              aria-pressed={on}
              onClick={() => updatePrefs(on ? { showSub: false } : { subLang: code, showSub: true })}
            >
              {subLabel(code)}
            </button>
          )
        })}
      </div>

      {player.failed && (
        <p className="err" role="alert">
          Không phát được audio của bài này.{' '}
          <button className="btn" onClick={player.retry}>
            Thử lại
          </button>
        </p>
      )}

      <ol className="sentence-list" ref={listRef}>
        {sentences.map((s, i) => (
          <SentenceRow
            key={s.id}
            index={i}
            sentence={s}
            active={i === active}
            showText={prefs.showText}
            sub={subText(s, subLang)}
            showSub={prefs.showSub}
            revealed={revealed.has(i)}
            onPlay={playSentence}
            onToggleReveal={toggleReveal}
          />
        ))}
      </ol>

      {showJump && active >= 0 && (
        <button className="btn primary jump-btn" onClick={backToActive}>
          Về câu đang phát
        </button>
      )}

      <div className="listen-bar" role="group" aria-label="Điều khiển phát">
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
        <div className="listen-chips">
          <button className="btn chip" aria-haspopup="listbox" aria-expanded={speedOpen} onClick={() => setSpeedOpen((o) => !o)}>
            Tốc độ: {formatSpeed(prefs.rate)}
          </button>
          <span className="chip time">
            {formatDuration(time)} / {formatDuration(total)}
          </span>
        </div>
        <input
          className="seek"
          type="range"
          min={0}
          max={total || 1}
          step={0.1}
          value={Math.min(time, total || 1)}
          aria-label="Vị trí phát"
          aria-valuetext={`${formatDuration(time)} trên ${formatDuration(total)}`}
          onChange={(e) => player.seek(Number(e.target.value))}
        />
        <div className="listen-controls">
          <ControlButton label="Câu trước" onClick={goPrevious}>
            <Icon d="M6 5h2v14H6zM20 5v14L9 12z" />
          </ControlButton>
          <ControlButton label="Lùi 5 giây" onClick={() => player.skip(-5)}>
            <span className="skip">−5</span>
          </ControlButton>
          <ControlButton label={playing ? 'Tạm dừng' : 'Phát'} big onClick={player.toggle}>
            {playing ? <Icon d="M7 5h4v14H7zM13 5h4v14h-4z" /> : <Icon d="M8 5v14l11-7z" />}
          </ControlButton>
          <ControlButton label="Tiến 5 giây" onClick={() => player.skip(5)}>
            <span className="skip">+5</span>
          </ControlButton>
          <ControlButton label="Câu sau" onClick={goNext}>
            <Icon d="M16 5h2v14h-2zM4 5v14l11-7z" />
          </ControlButton>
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

function ControlButton({ label, big, onClick, children }: { label: string; big?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button className={`ctl${big ? ' big' : ''}`} aria-label={label} title={label} onClick={onClick}>
      {children}
    </button>
  )
}

const SentenceRow = memo(function SentenceRow({
  index,
  sentence,
  active,
  showText,
  sub,
  showSub,
  revealed,
  onPlay,
  onToggleReveal,
}: {
  index: number
  sentence: TimedSentence
  active: boolean
  showText: boolean
  /** The translated subtitle in the language in use, if this sentence has one. */
  sub: string | undefined
  showSub: boolean
  /** The learner revealed this sentence with the eye button (shows English and the translation). */
  revealed: boolean
  onPlay: (index: number) => void
  onToggleReveal: (index: number) => void
}) {
  const text = showText || revealed
  const translated = showSub || revealed
  // The eye only matters when something of this sentence is hidden by the switches.
  const canReveal = !showText || (!showSub && !!sub)
  return (
    <li className={`sentence-row${active ? ' active' : ''}`} data-active={active} aria-current={active ? 'true' : undefined}>
      <button className="replay" aria-label={`Nghe câu ${index + 1}`} title="Nghe câu này" onClick={() => onPlay(index)}>
        ↺
      </button>
      <button className="sentence-text" onClick={() => onPlay(index)} tabIndex={-1}>
        {text ? <span className="en">{sentence.text}</span> : <span className="en muted">Câu {index + 1}</span>}
        {translated && sub && <span className="vi">{sub}</span>}
      </button>
      {canReveal && (
        <button
          className="eye"
          aria-label={revealed ? `Ẩn phụ đề câu ${index + 1}` : `Hiện phụ đề câu ${index + 1}`}
          aria-pressed={revealed}
          title={revealed ? 'Ẩn phụ đề câu này' : 'Hiện phụ đề câu này'}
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
function SpeedMenu({ rate, onPick, onClose }: { rate: number; onPick: (rate: number) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })
  useEffect(() => {
    const onDown = (e: Event) => {
      const target = e.target as HTMLElement
      if (!ref.current?.contains(target) && !target.closest?.('[aria-haspopup="listbox"]')) closeRef.current()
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
  }, [])
  return (
    <div className="speed-menu" role="listbox" aria-label="Tốc độ phát" ref={ref}>
      {[...SPEEDS].reverse().map((r) => (
        <button key={r} role="option" aria-selected={r === rate} className={r === rate ? 'on' : ''} onClick={() => onPick(r)}>
          Tốc độ: {formatSpeed(r)}
        </button>
      ))}
    </div>
  )
}
