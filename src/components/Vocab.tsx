import { useEffect, useRef, useState } from 'react'
import { useLang } from '../hooks/useLang.ts'
import type { MediaLesson, StaticLesson } from '../lib/types.ts'
import { loadVocabRead, saveVocabRead, withVocabRead } from '../lib/vocabRead.ts'
import { loadFavorites, saveFavorites, toggleWord, type Favorites } from '../lib/favorites.ts'
import { getLanguage } from '../lib/languages.ts'
import { speak, stopSpeaking, ttsSupported } from '../lib/tts.ts'
import { BackIcon, FavoriteIcon, HeadphonesIcon, PencilIcon, SpeakerIcon } from './icons.tsx'

/**
 * The vocabulary of a lesson on a screen of its own, to look through before listening. The headphones
 * button starts the lesson; back returns to the list. Scrolling to the end of the list marks the vocabulary
 * as read (the book button on the card turns green).
 */
export function Vocab({ lesson, onBack, onListen, onDictate, onRead }: { lesson: StaticLesson | MediaLesson; onBack: () => void; onListen: () => void; onDictate: () => void; onRead?: () => void }) {
  const { m } = useLang()
  const vocab = lesson.vocab ?? []
  // The same stars as the Từ vựng tab (Home reads them again when it comes back).
  const [favorites, setFavorites] = useState<Favorites>(loadFavorites)
  const star = (word: string) => {
    const next = toggleWord(favorites, word)
    setFavorites(next)
    saveFavorites(next)
  }
  // The speaker beside a word reads it aloud with the device voice (tap again to stop).
  const [speaking, setSpeaking] = useState<string | null>(null)
  const canSpeak = ttsSupported()
  const tts = getLanguage(lesson.langId).tts
  // "Read the whole list": the words one after the other. Each run has a number; a stale run (stopped, or the screen left) does nothing.
  const [readingAll, setReadingAll] = useState(false)
  const run = useRef(0)
  const rowsRef = useRef<HTMLDListElement>(null)
  const endQueue = () => {
    run.current++
    setReadingAll(false)
  }
  const stopAll = () => {
    endQueue()
    stopSpeaking()
    setSpeaking(null)
  }
  const readAll = () => {
    if (readingAll) {
      stopAll()
      return
    }
    const mine = ++run.current
    setReadingAll(true)
    const step = (i: number) => {
      if (mine !== run.current) return
      if (i >= vocab.length) {
        setReadingAll(false)
        setSpeaking(null)
        return
      }
      setSpeaking(`w${i}`)
      rowsRef.current?.children[i]?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      const started = speak(vocab[i].word, tts, 1, () => {
        if (mine === run.current) window.setTimeout(() => step(i + 1), 400)
      })
      if (!started) stopAll()
    }
    step(0)
  }
  /** `key` names what is read ("w3" = word 3, "e3" = its example), to show which button is on. */
  const say = (key: string, text: string, rate = 1) => {
    endQueue() // a tap on one speaker ends "read the whole list"
    if (speaking === key && rate === 1) {
      stopSpeaking()
      setSpeaking(null)
      return
    }
    setSpeaking(key)
    if (!speak(text, tts, rate, () => setSpeaking((now) => (now === key ? null : now)))) setSpeaking(null)
  }
  useEffect(
    () => () => {
      run.current++ // a pending step of the list must not go on
      stopSpeaking() // leaving the screen stops the voice
    },
    [],
  )
  const end = useRef<HTMLDivElement>(null)
  const onReadRef = useRef(onRead)
  useEffect(() => {
    onReadRef.current = onRead
  })
  useEffect(() => {
    const el = end.current
    if (!el || vocab.length === 0) return
    const seen = () => {
      const ids = loadVocabRead()
      const next = withVocabRead(ids, lesson.id)
      if (next !== ids) saveVocabRead(next)
      onReadRef.current?.() // the vocabulary counts as studied today
    }
    if (typeof IntersectionObserver === 'undefined') {
      seen()
      return
    }
    const watcher = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        seen()
        watcher.disconnect()
      }
    })
    watcher.observe(el)
    return () => watcher.disconnect()
  }, [lesson.id, vocab.length])
  return (
    <div className="stack vocab-screen">
      <div className="vocab-head">
        <button className="btn icon" onClick={onBack} aria-label={m.vocab.back} title={m.vocab.back}>
          <BackIcon />
        </button>
        <div className="vocab-title">
          <h2>{m.vocab.title}</h2>
          <span className="muted">
            {m.vocab.count(lesson.title, vocab.length)}
          </span>
        </div>
        <button className="btn icon" onClick={onDictate} aria-label={`${m.listen.writing}: ${lesson.title}`} title={m.listen.writing}>
          <PencilIcon />
        </button>
        <button className="btn primary icon" onClick={onListen} aria-label={`${m.vocab.listen}: ${lesson.title}`} title={m.vocab.listen}>
          <HeadphonesIcon />
        </button>
      </div>
      {vocab.length === 0 && <p className="muted">{m.vocab.none}</p>}
      {canSpeak && vocab.length > 0 && (
        <button className="btn read-all" aria-pressed={readingAll} onClick={readAll}>
          <SpeakerIcon size={18} />
          {readingAll ? m.vocab.readStop : m.vocab.readAll}
        </button>
      )}
      <section className="card vocab" aria-label={m.vocab.ofLesson(lesson.title)}>
        <dl ref={rowsRef}>
          {vocab.map((v, i) => (
            <div key={i} className={readingAll && speaking === `w${i}` ? 'reading' : undefined}>
              <dt>
                <span className="vocab-wordrow">
                  <button
                    className="fav-mini"
                    aria-pressed={favorites.words.includes(v.word.trim().toLowerCase())}
                    aria-label={m.words.star(favorites.words.includes(v.word.trim().toLowerCase()), v.word)}
                    title={m.words.star(favorites.words.includes(v.word.trim().toLowerCase()), v.word)}
                    onClick={() => star(v.word)}
                  >
                    <FavoriteIcon size={18} filled={favorites.words.includes(v.word.trim().toLowerCase())} />
                  </button>
                  {v.word}
                  {canSpeak && (
                    <SayButton on={speaking === `w${i}`} label={m.words.say(v.word)} hint={m.vocab.slowHint} size={18} onSay={(rate) => say(`w${i}`, v.word, rate)} />
                  )}
                </span>
                {v.ipa && <span className="ipa">{v.ipa}</span>}
              </dt>
              <dd>
                {v.meaning}
                {v.example && (
                  <span className="example">
                    {canSpeak && (
                      <SayButton on={speaking === `e${i}`} label={m.vocab.sayExample(v.example)} hint={m.vocab.slowHint} size={16} onSay={(rate) => say(`e${i}`, v.example ?? '', rate)} />
                    )}
                    {v.example}
                  </span>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <div ref={end} aria-hidden="true" />
    </div>
  )
}

/** Pace of a slow reading (times the normal pace). */
export const SLOW_RATE = 0.7
/** How long a press must last to count as "hold" (ms). */
const HOLD_MS = 450

/**
 * The speaker button: a tap reads at the normal pace, holding it (or Shift + click) reads slowly.
 * `onSay` gets the pace. A hold must not also fire the click that follows it.
 */
function SayButton({ on, label, hint, size, onSay }: { on: boolean; label: string; hint: string; size: number; onSay: (rate: number) => void }) {
  const timer = useRef<number | undefined>(undefined)
  const held = useRef(false)
  const cancel = () => window.clearTimeout(timer.current)
  return (
    <button
      className="fav-mini words-say"
      aria-pressed={on}
      aria-label={label}
      title={`${label} (${hint})`}
      onPointerDown={() => {
        held.current = false
        cancel()
        timer.current = window.setTimeout(() => {
          held.current = true
          onSay(SLOW_RATE)
        }, HOLD_MS)
      }}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={(e) => e.preventDefault()} // a long press on a phone would open the browser menu
      onClick={(e) => {
        if (held.current) {
          held.current = false
          return
        }
        onSay(e.shiftKey ? SLOW_RATE : 1)
      }}
    >
      <SpeakerIcon size={size} />
    </button>
  )
}
