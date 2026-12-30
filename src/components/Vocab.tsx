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
  /** `key` names what is read ("w3" = word 3, "e3" = its example), to show which button is on. */
  const say = (key: string, text: string) => {
    if (speaking === key) {
      stopSpeaking()
      setSpeaking(null)
      return
    }
    setSpeaking(key)
    if (!speak(text, tts, 1, () => setSpeaking((now) => (now === key ? null : now)))) setSpeaking(null)
  }
  useEffect(() => stopSpeaking, []) // leaving the screen stops the voice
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
      <section className="card vocab" aria-label={m.vocab.ofLesson(lesson.title)}>
        <dl>
          {vocab.map((v, i) => (
            <div key={i}>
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
                    <button className="fav-mini words-say" aria-pressed={speaking === `w${i}`} aria-label={m.words.say(v.word)} title={m.words.say(v.word)} onClick={() => say(`w${i}`, v.word)}>
                      <SpeakerIcon size={18} />
                    </button>
                  )}
                </span>
                {v.ipa && <span className="ipa">{v.ipa}</span>}
              </dt>
              <dd>
                {v.meaning}
                {v.example && (
                  <span className="example">
                    {canSpeak && (
                      <button className="fav-mini words-say" aria-pressed={speaking === `e${i}`} aria-label={m.vocab.sayExample(v.example)} title={m.vocab.sayExample(v.example)} onClick={() => say(`e${i}`, v.example ?? '')}>
                        <SpeakerIcon size={16} />
                      </button>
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
