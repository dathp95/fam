import { useLang } from '../hooks/useLang.ts'

interface Props {
  onBack: () => void
}

/** How to use the app and its study modes (vocabulary, writing, listening, cinema F / A / M). Text in messages.ts. */
export function Guide({ onBack }: Props) {
  const { m } = useLang()
  const g = m.guide
  return (
    <div className="stack">
      <button className="btn link" onClick={onBack}>
        {g.back}
      </button>
      <h2>{g.title}</h2>
      <p>{g.intro}</p>
      {g.sections.map((section, i) => (
        <section key={section.title} className="card stack" aria-labelledby={`guide-${i}`}>
          <h3 id={`guide-${i}`}>{section.title}</h3>
          <ul className="guide-list">
            {section.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
