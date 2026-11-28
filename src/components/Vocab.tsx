import type { MediaLesson, StaticLesson } from '../lib/types.ts'
import { BackIcon, HeadphonesIcon } from './icons.tsx'

/**
 * The vocabulary of a lesson on a screen of its own, to look through before listening. The headphones
 * button starts the lesson; back returns to the list.
 */
export function Vocab({ lesson, onBack, onListen }: { lesson: StaticLesson | MediaLesson; onBack: () => void; onListen: () => void }) {
  const vocab = lesson.vocab ?? []
  return (
    <div className="stack vocab-screen">
      <div className="vocab-head">
        <button className="btn icon" onClick={onBack} aria-label="Về danh sách" title="Về danh sách">
          <BackIcon />
        </button>
        <div className="vocab-title">
          <h2>Từ vựng</h2>
          <span className="muted">
            {lesson.title} · {vocab.length} từ
          </span>
        </div>
        <button className="btn primary icon" onClick={onListen} aria-label={`Nghe: ${lesson.title}`} title="Nghe">
          <HeadphonesIcon />
        </button>
      </div>
      {vocab.length === 0 && <p className="muted">Bài này chưa có từ vựng.</p>}
      <section className="card vocab" aria-label={`Từ vựng của ${lesson.title}`}>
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
    </div>
  )
}
