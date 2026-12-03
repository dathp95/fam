import { useMemo, useState } from 'react'
import { useLang } from '../hooks/useLang.ts'
import { dayString, effectiveStreak, type Progress } from '../lib/progress.ts'
import { monthGrid, monthsBetween, weekDays, type DayCell } from '../lib/streak.ts'
import { BackIcon, FlameIcon, LineIcon } from './icons.tsx'

interface Props {
  progress: Progress
  onBack: () => void
}

/** The streak screen: a big flame with the day count, this week, and a calendar of every month with activity. */
export function Streak({ progress, onBack }: Props) {
  const { m } = useLang()
  const [now] = useState(() => new Date())
  const streak = effectiveStreak(progress, now)
  const listenedToday = progress.days.includes(dayString(now))

  // Months from the first active day to now; the calendar opens on the current one.
  const months = useMemo(() => {
    const first = progress.days[0]
    const from = first ? new Date(Number(first.slice(0, 4)), Number(first.slice(5, 7)) - 1, 1) : now
    return monthsBetween(from, now)
  }, [progress.days, now])
  const [index, setIndex] = useState(months.length - 1)
  const shown = months[Math.min(Math.max(index, 0), months.length - 1)]

  return (
    <div className="stack streak-screen">
      <div className="listen-head">
        <button className="btn icon" aria-label={m.streak.home} title={m.streak.home} onClick={onBack}>
          <BackIcon />
        </button>
        <h2>{m.streak.title}</h2>
      </div>

      <section className="card streak-hero" aria-label={m.streak.heroAria(streak)}>
        <FlameIcon size={120} number={streak} active={streak > 0} />
        <p className="streak-title">{m.streak.days(streak)}</p>
        <p className="muted">{listenedToday ? m.streak.listenedToday : m.streak.listenToday}</p>
        <div className="week-row" role="group" aria-label={m.streak.thisWeek}>
          {m.streak.weekdays.map((name) => (
            <span key={name} className="weekday">
              {name}
            </span>
          ))}
          {weekDays(progress.days, now).map((c) => (
            <DayMark key={c.date} cell={c} />
          ))}
        </div>
      </section>

      <section className="card stack" aria-label={m.streak.calendar}>
        <div className="month-nav">
          <button
            className="btn icon"
            aria-label={m.streak.prevMonth}
            title={m.streak.prevMonth}
            disabled={index <= 0}
            onClick={() => setIndex(index - 1)}
          >
            <LineIcon>
              <path d="m15 18-6-6 6-6" />
            </LineIcon>
          </button>
          <b>{m.streak.month(shown.year, shown.month)}</b>
          <button
            className="btn icon"
            aria-label={m.streak.nextMonth}
            title={m.streak.nextMonth}
            disabled={index >= months.length - 1}
            onClick={() => setIndex(index + 1)}
          >
            <LineIcon>
              <path d="m9 18 6-6-6-6" />
            </LineIcon>
          </button>
        </div>
        <div className="calendar" role="grid" aria-label={m.streak.month(shown.year, shown.month)}>
          {m.streak.weekdays.map((name) => (
            <span key={name} className="weekday" role="columnheader">
              {name}
            </span>
          ))}
          {monthGrid(shown.year, shown.month, progress.days, now)
            .flat()
            .map((c) => (
              <DayMark key={c.date} cell={c} />
            ))}
        </div>
      </section>
    </div>
  )
}

/** One day: a flame with the date when something was listened to that day, else just the date. */
function DayMark({ cell: c }: { cell: DayCell }) {
  const { m } = useLang()
  const label = m.streak.dayLabel(c.day, c.active, c.isToday)
  return (
    <span className={`day${c.inMonth ? '' : ' outside'}${c.future ? ' future' : ''}${c.isToday ? ' today' : ''}`} role="gridcell" aria-label={label}>
      {c.active ? <FlameIcon size={40} number={c.day} active /> : <span className="num">{c.day}</span>}
      {c.isToday && <i className="dot" aria-hidden="true" />}
    </span>
  )
}
