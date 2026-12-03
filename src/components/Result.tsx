import { useLang } from '../hooks/useLang.ts'
import { averageScore } from '../lib/diff.ts'

interface Props {
  scores: number[]
  gained: number
  onAgain: () => void
  onHome: () => void
}

export function Result({ scores, gained, onAgain, onHome }: Props) {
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

        <div className="row">
          <button className="btn primary" onClick={onAgain}>
            {m.result.again}
          </button>
          <button className="btn" onClick={onHome}>
            {m.result.home}
          </button>
        </div>
      </div>
    </div>
  )
}
