import { useEffect, type CSSProperties } from 'react'
import { useLang } from '../hooks/useLang.ts'
import { congratsTitle, type Celebration } from '../lib/celebrate.ts'
import { FlameIcon, StarIcon } from './icons.tsx'

/** How long the celebration stays (tap to close earlier). It never blocks playback. */
const SHOW_MS = 4500

const PIECES = 22
const COLORS = ['var(--xp)', 'var(--accent)', 'var(--ok)', 'var(--ink)'] as const

/** Confetti: fixed positions and timings derived from the index, so it looks random but is stable. */
const piece = (i: number): CSSProperties =>
  ({
    '--x': `${((i * 37) % 100) - 50}%`,
    '--drift': `${((i * 53) % 60) - 30}px`,
    '--delay': `${(i % 7) * 60}ms`,
    '--rot': `${(i * 47) % 360}deg`,
    '--dur': `${1100 + ((i * 29) % 600)}ms`,
    background: COLORS[i % COLORS.length],
  }) as CSSProperties

/**
 * "You finished a lesson": a star, the XP earned, an XP bar filling up, the streak, a short
 * congratulation and some confetti. Shown over the screen for a few seconds, tap to close.
 * Give it `key={data.id}` so a new celebration restarts the animation.
 */
export function CelebrationToast({ data, onDone }: { data: Celebration; onDone: () => void }) {
  const { m } = useLang()
  useEffect(() => {
    const id = window.setTimeout(onDone, SHOW_MS)
    return () => window.clearTimeout(id)
  }, [onDone])

  return (
    <div className="celebrate" role="status" aria-live="polite" onClick={onDone}>
      <div className="confetti" aria-hidden="true">
        {Array.from({ length: PIECES }, (_, i) => (
          <i key={i} style={piece(i)} />
        ))}
      </div>
      <div className="celebrate-card">
        <span className="celebrate-star">
          <StarIcon size={44} />
        </span>
        <b className="celebrate-title">{congratsTitle(data.count, data.levelUp, data.pick, m.celebrate)}</b>
        <span className="celebrate-xp">+{data.xp} XP</span>
        <div className="xpbar celebrate-bar" aria-hidden="true">
          <i style={{ '--from': `${data.fromPct}%`, '--to': `${data.toPct}%` } as CSSProperties} />
        </div>
        {data.streak > 0 && (
          <span className="celebrate-streak" title={m.celebrate.streakDays(data.streak)}>
            <FlameIcon size={22} number={data.streak} />
            <span>{data.newDay ? m.celebrate.streakCounted : m.celebrate.streakDays(data.streak)}</span>
          </span>
        )}
      </div>
    </div>
  )
}
