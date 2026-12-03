import { useEffect, useRef } from 'react'
import { useLang } from '../hooks/useLang.ts'
import type { MediaLesson, StaticLesson } from '../lib/types.ts'
import { loadVocabRead, saveVocabRead, withVocabRead } from '../lib/vocabRead.ts'
import { BackIcon, HeadphonesIcon } from './icons.tsx'

/**
 * The vocabulary of a lesson on a screen of its own, to look through before listening. The headphones
 * button starts the lesson; back returns to the list. Scrolling to the end of the list marks the vocabulary
 * as read (the book button on the card turns green).
 */
export function Vocab({ lesson, onBack, onListen }: { lesson: StaticLesson | MediaLesson; onBack: () => void; onListen: () => void }) {
  const { m } = useLang()
  const vocab = lesson.vocab ?? []
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = end.current
    if (!el || vocab.length === 0) return
    const seen = () => {
      const ids = loadVocabRead()
      const next = withVocabRead(ids, lesson.id)
      if (next !== ids) saveVocabRead(next)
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
                {v.word}
                {v.ipa && <span className="ipa">{v.ipa}</span>}
              </dt>
              <dd>
                {v.meaning}
                {v.example && <span className="example">{v.example}</span>}
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <div ref={end} aria-hidden="true" />
    </div>
  )
}
