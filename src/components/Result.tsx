import { useLang } from '../hooks/useLang.ts'
import { averageScore } from '../lib/diff.ts'
import { BookIcon, HeadphonesIcon, HomeIcon, UndoIcon } from './icons.tsx'

interface Props {
  scores: number[]
  gained: number
  onAgain: () => void
  onHome: () => void
  /** Name of the folder the Home button goes to (the folder of the lesson); absent: it goes to the home screen. */
  homeFolder?: string
  /** Listen to the lesson / look through its vocabulary; absent when the lesson cannot (no audio file, no words). */
  onListen?: () => void
  onVocab?: () => void
}

export function Result({ scores, gained, onAgain, onHome, homeFolder, onListen, onVocab }: Props) {
  const { m } = useLang()
  const avg = averageScore(scores)
  const perfect = scores.filter((x) => x === 100).length
  return (
    <div className="stack">
      <div className="card stack">
        <h2>{m.result.title}</h2>
        <div className="row">
          <div className="score">{avg}</div>
          <div>
            <div className="muted">{m.result.average}</div>
            <div className="gain">+{gained} XP</div>
          </div>
        </div>
        <p className="muted">
          {m.result.perfect(perfect, scores.length)}
        </p>

        <div className="row result-actions">
          <button className="btn primary icon" onClick={onAgain} aria-label={m.result.again} title={m.result.again}>
            <UndoIcon />
          </button>
          {onListen && (
            <button className="btn icon" onClick={onListen} aria-label={m.result.listen} title={m.result.listen}>
              <HeadphonesIcon />
            </button>
          )}
          {onVocab && (
            <button className="btn icon" onClick={onVocab} aria-label={m.result.vocab} title={m.result.vocab}>
              <BookIcon />
            </button>
          )}
          <button className="btn icon" onClick={onHome} aria-label={homeFolder ? m.result.folder(homeFolder) : m.result.home} title={homeFolder ? m.result.folder(homeFolder) : m.result.home}>
            <HomeIcon />
          </button>
        </div>
      </div>
    </div>
  )
}
