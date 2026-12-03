import { useLang } from '../hooks/useLang.ts'
import { effectiveStreak, levelOf, xpIntoLevel, XP_PER_LEVEL, type Progress } from '../lib/progress.ts'
import { FlameIcon } from './icons.tsx'

/** Level, total XP (with the bar to the next level) and the day streak. Shared by Home and Practice. */
export function ProgressStats({ progress, onStreak }: { progress: Progress; /** Opens the streak calendar (the flame becomes a button). */ onStreak?: () => void }) {
  const { m } = useLang()
  const pct = xpIntoLevel(progress.xp)
  const streak = effectiveStreak(progress)
  const flame = <FlameIcon size={36} number={streak} active={streak > 0} />
  const streakLabel = m.stats.streak(streak)
  return (
    <>
      <div className="stat">
        <b>Lv {levelOf(progress.xp)}</b>
        <span>{m.stats.level}</span>
      </div>
      <div className="stat">
        <div className="xpbar" role="img" aria-label={m.stats.levelBar}>
          <i style={{ width: `${pct}%` }} />
        </div>
        <span>
          {m.stats.xpLeft(progress.xp, XP_PER_LEVEL - pct)}
        </span>
      </div>
      {onStreak ? (
        <button className="stat streak-stat" aria-label={streakLabel} title={streakLabel} onClick={onStreak}>
          {flame}
        </button>
      ) : (
        <div className="stat streak-stat" role="img" aria-label={streakLabel} title={streakLabel}>
          {flame}
        </div>
      )}
    </>
  )
}
