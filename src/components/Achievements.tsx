import { useMemo, type ReactNode } from 'react'
import { useKept } from '../hooks/useKept.ts'
import { useLang } from '../hooks/useLang.ts'
import type { Progress } from '../lib/progress.ts'
import { computeStats, recentDays, sampleDays } from '../lib/stats.ts'
import type { MediaLesson, StaticLesson } from '../lib/types.ts'
import { BookIcon, ChartIcon, CheckIcon, HeadphonesIcon, PencilIcon } from './icons.tsx'

type Section = 'vocab' | 'listen' | 'write' | 'stats'
type Lesson = StaticLesson | MediaLesson

const day = (t: number): string => (Number.isFinite(t) && t > 0 ? new Date(t).toLocaleDateString() : '')

/** The Thành tích tab: the lessons the learner has finished, by kind (vocabulary read, listened to the end, dictation passed). */
export function Achievements({
  lessons: all,
  progress,
  vocabRead,
  onVocab,
  onListen,
  onDictate,
}: {
  lessons: Lesson[]
  progress: Progress
  vocabRead: ReadonlySet<string>
  onVocab: (lesson: Lesson) => void
  onListen: (lesson: Lesson) => void
  onDictate: (lesson: Lesson) => void
}) {
  const { m } = useLang()
  // Kept: Back from a lesson opened here returns to the same section.
  const [section, setSection] = useKept<Section>('ach.section', 'stats')
  // One row per lesson id: progress is kept by id, so a repeated id would draw the same lesson twice (and share one React key).
  const lessons = useMemo(() => [...new Map(all.map((l) => [l.id, l])).values()], [all])

  const rows: { lesson: Lesson; meta: string }[] =
    section === 'stats'
      ? []
      : section === 'vocab'
      ? lessons.filter((l) => vocabRead.has(l.id)).map((lesson) => ({ lesson, meta: m.ach.words((lesson.vocab ?? []).length) }))
      : section === 'listen'
        ? lessons
            .filter((l) => Object.hasOwn(progress.listens, l.id) && progress.listens[l.id].count > 0)
            .sort((a, b) => progress.listens[b.id].last.localeCompare(progress.listens[a.id].last))
            .map((lesson) => {
              const info = progress.listens[lesson.id]
              return { lesson, meta: `${m.ach.times(info.count)} · ${day(Date.parse(info.last))}` }
            })
        : lessons
            .filter((l) => Object.hasOwn(progress.lessonsDone, l.id))
            .sort((a, b) => progress.lessonsDone[b.id].at - progress.lessonsDone[a.id].at)
            .map((lesson) => {
              const done = progress.lessonsDone[lesson.id]
              return { lesson, meta: `${m.ach.score(Math.round(done.best))} · ${day(done.at)}` }
            })

  const sections: { id: Section; label: string; icon: ReactNode }[] = [
    { id: 'stats', label: m.ach.stats, icon: <ChartIcon size={18} /> },
    { id: 'listen', label: m.ach.listen, icon: <HeadphonesIcon size={18} /> },
    { id: 'write', label: m.ach.write, icon: <PencilIcon size={18} /> },
    { id: 'vocab', label: m.ach.vocab, icon: <BookIcon size={18} /> },
  ]
  const stats = useMemo(() => computeStats(progress, vocabRead), [progress, vocabRead])
  const demo = new URLSearchParams(window.location.search).get('demo') === 'days'
  const days = useMemo(() => (demo ? sampleDays(30) : recentDays(progress, 30)), [progress, demo])
  // One colour per kind, always the same one (see --kind-* in index.css); the number is printed, so colour is never the only cue.
  const bars: { kind: 'listen' | 'write' | 'vocab'; label: string; value: number }[] = [
    { kind: 'listen', label: m.ach.listen, value: stats.lessonsHeard },
    { kind: 'write', label: m.ach.write, value: stats.lessonsWritten },
    { kind: 'vocab', label: m.ach.vocab, value: stats.vocabRead },
  ]
  // Bars are scaled to the longest of the three, so a few lessons among hundreds still show as a readable bar.
  const longest = Math.max(...bars.map((b) => b.value), 1)
  const L = m.ach.statLabels
  const groups: { title: string; tiles: [string, string | number][] }[] = [
    { title: m.ach.group.habit, tiles: [[L.level, stats.level], [L.xp, stats.xp], [L.streak, stats.streak], [L.last7, `${stats.last7}/7`], [L.last30, `${stats.last30}/30`], [L.activeDays, stats.activeDays]] },
    { title: m.ach.group.listen, tiles: [[L.lessonsHeard, stats.lessonsHeard], [L.listens, stats.listens]] },
    { title: m.ach.group.vocab, tiles: [[L.vocabRead, stats.vocabRead]] },
    { title: m.ach.group.write, tiles: [[L.lessonsWritten, stats.lessonsWritten], [L.attempts, stats.attempts], [L.averageBest, stats.lessonsWritten === 0 ? '–' : stats.averageBest], [L.sentences, stats.sentences]] },
  ]
  const open = section === 'vocab' ? onVocab : section === 'listen' ? onListen : onDictate

  return (
    <div className="stack ach">
      <div className="row ach-tabs" role="group" aria-label={m.tabs.achievements}>
        {sections.map((s) => (
          <button key={s.id} className="btn chip icon-chip" aria-pressed={section === s.id} aria-label={s.label} title={s.label} onClick={() => setSection(s.id)}>
            {s.icon}
          </button>
        ))}
      </div>
      {section === 'stats' && (
        <section className="card chart" aria-label={m.ach.chartLessons}>
          <h3>{m.ach.chartLessons}</h3>
          <ul className="bars">
            {bars.map((b) => (
              <li key={b.kind} className="bar-row">
                <span className="bar-label">{b.label}</span>
                <span className="bar-track" role="img" aria-label={`${b.label}: ${b.value}`}>
                  <i className={`bar-fill kind-${b.kind}`} style={{ width: `${b.value === 0 ? 0 : Math.max(3, (b.value / longest) * 100)}%` }} />
                </span>
                <b className="bar-value">{b.value}</b>
              </li>
            ))}
          </ul>
          <h3>{m.ach.chartDays}</h3>
          <div className="day-strip" role="img" aria-label={`${m.ach.chartDays}: ${stats.last30}/30`}>
            {days.map((d) => (
              <i key={d.day} className={d.active ? `on s${d.skills ?? 'x'}` : ''} title={d.day} />
            ))}
          </div>
          <ul className="day-legend">
            <li>
              <i /> {m.ach.legend.none}
            </li>
            {([3, 2, 1] as const).map((n) => (
              <li key={n}>
                <i className={`on s${n}`} /> {m.ach.legend[n]}
              </li>
            ))}
            {days.some((d) => d.skills === null) && (
              <li>
                <i className="on sx" /> {m.ach.legend.unknown}
              </li>
            )}
          </ul>
        </section>
      )}
      {section === 'stats' &&
        groups.map((g) => (
          <section key={g.title} className="stats-group" aria-label={g.title}>
            <h3>{g.title}</h3>
            <div className="stats-grid">
              {g.tiles.map(([label, value]) => (
                <div key={label} className="card stat-tile">
                  <b>{value}</b>
                  <span className="muted">{label}</span>
                </div>
              ))}
            </div>
          </section>
        ))}
      {section !== 'stats' && (
        <p className="muted ach-count" role="status">
          {rows.length === 0 ? m.ach.empty[section] : m.ach.count(rows.length)}
        </p>
      )}
      <ul className="words-list">
        {rows.map(({ lesson, meta }) => (
          <li key={lesson.id}>
            <button className="card ach-row" onClick={() => open(lesson)}>
              <span className="ach-title">
                <b>{lesson.title}</b>
                <span className="muted">{meta}</span>
              </span>
              <CheckIcon size={18} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
