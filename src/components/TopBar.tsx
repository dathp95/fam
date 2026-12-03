import { useLang } from '../hooks/useLang.ts'
import { FamLogo } from './brand/FamLogo.tsx'
import { FlagIcon } from './icons.tsx'
import { LANGUAGES, DEFAULT_LANGUAGE_ID } from '../lib/languages.ts'
import type { Progress } from '../lib/progress.ts'
import { ProgressStats } from './ProgressStats.tsx'

interface Props {
  progress: Progress
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  /** Tapping the logo goes back to the home screen. */
  onHome: () => void
  /** The flame was tapped: show the streak calendar. */
  onStreak: () => void
}

export function TopBar({ progress, theme, onToggleTheme, onHome, onStreak }: Props) {
  const { lang, m, toggle } = useLang()
  return (
    <header className="top">
      <button className="brand" onClick={onHome} aria-label={m.top.brandAria}>
        <FamLogo variant="wordmark" height={36} />
        <small>{m.top.tagline(LANGUAGES[DEFAULT_LANGUAGE_ID].name)}</small>
      </button>
      <ProgressStats progress={progress} onStreak={onStreak} />
      <button
        className="theme-toggle"
        onClick={onToggleTheme}
        aria-label={theme === 'dark' ? m.top.themeToLight : m.top.themeToDark}
      >
        <span aria-hidden="true">{theme === 'dark' ? '☀️' : '🌕'}</span>
      </button>
      <button className="lang-toggle" onClick={toggle} aria-label={m.top.langAria(m.top.langName[lang])} title={m.top.langName[lang]}>
        <FlagIcon lang={lang} />
      </button>
    </header>
  )
}
