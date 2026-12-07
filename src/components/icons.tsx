import type { ReactNode } from 'react'

/** Shared line icons (24x24, stroke follows the text colour). Always decorative: the button carries the label. */
export function LineIcon({ children, size = 24 }: { children: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}

type IconProps = { size?: number }

/** Back (to the list). */
export const BackIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <path d="m12 19-7-7 7-7" />
    <path d="M19 12H5" />
  </LineIcon>
)

/** A house: back to the home page. */
export const HomeIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <path d="m3 11 9-8 9 8" />
    <path d="M5 10v10h5v-6h4v6h5V10" />
  </LineIcon>
)

/** Headphones: listening. */
export const HeadphonesIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3" />
  </LineIcon>
)

/** Clock with a back arrow: recently listened. */
export const HistoryIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
    <path d="M12 7v5l4 2" />
  </LineIcon>
)

/** A list with ticks: choose several lessons. */
export const ListChecksIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <path d="m3 17 2 2 4-4" />
    <path d="m3 7 2 2 4-4" />
    <path d="M13 6h8" />
    <path d="M13 12h8" />
    <path d="M13 18h8" />
  </LineIcon>
)

export const MenuIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <path d="M4 6h16" />
    <path d="M4 12h16" />
    <path d="M4 18h16" />
  </LineIcon>
)

export const LockIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <rect x="4" y="11" width="16" height="10" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </LineIcon>
)

export const UnlockIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <rect x="4" y="11" width="16" height="10" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 7.5-2" />
  </LineIcon>
)

export const XIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </LineIcon>
)

export const LinkIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
  </LineIcon>
)

export const DownloadIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <path d="M12 4v11" />
    <path d="M7.5 11 12 15.5 16.5 11" />
    <path d="M5 20h14" />
  </LineIcon>
)

export const InfoIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <circle cx="12" cy="12" r="10" />
    <path d="M12 16v-4" />
    <path d="M12 8h.01" />
  </LineIcon>
)

export const BookIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <path d="M12 7v14" />
    <path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z" />
  </LineIcon>
)

export const CheckIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <path d="M20 6 9 17l-5-5" />
  </LineIcon>
)

/** Two ticks: select all / clear all. */
export const CheckAllIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <path d="M18 6 7 17l-5-5" />
    <path d="m22 10-7.5 7.5L13 16" />
  </LineIcon>
)

/** Filled play triangle: continue where you stopped. */
export const PlayIcon = ({ size = 24 }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M8 5v14l11-7z" />
  </svg>
)

/** Points of a five-pointed star centred on (cx, cy), one tip up. */
const starPoints = (cx: number, cy: number, outer: number, inner: number): string =>
  Array.from({ length: 10 }, (_, k) => {
    const r = k % 2 === 0 ? outer : inner
    const a = -Math.PI / 2 + (k * Math.PI) / 5
    return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`
  }).join(' ')

/** A round flag: Vietnam (red, yellow star) or the United Kingdom (Union Jack). Decorative: the button carries the label. */
export const FlagIcon = ({ lang, size = 28 }: { lang: 'vi' | 'en'; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <defs>
      <clipPath id={`flag-round-${lang}`}>
        <circle cx="12" cy="12" r="11" />
      </clipPath>
    </defs>
    <g clipPath={`url(#flag-round-${lang})`}>
      {lang === 'vi' ? (
        <>
          <rect width="24" height="24" fill="#da251d" />
          <polygon points={starPoints(12, 12.6, 6.6, 2.6)} fill="#ffff00" />
        </>
      ) : (
        <>
          <rect width="24" height="24" fill="#012169" />
          <path d="M0 0 24 24M24 0 0 24" stroke="#ffffff" strokeWidth="4.8" />
          <path d="M0 0 24 24M24 0 0 24" stroke="#c8102e" strokeWidth="1.6" />
          <path d="M12 0v24M0 12h24" stroke="#ffffff" strokeWidth="6.4" />
          <path d="M12 0v24M0 12h24" stroke="#c8102e" strokeWidth="3.6" />
        </>
      )}
    </g>
    <circle cx="12" cy="12" r="11" fill="none" stroke="currentColor" strokeOpacity="0.25" />
  </svg>
)

/** Skip to the next one ("Bỏ qua"). */
export const SkipNextIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <path d="M5 4l10 8-10 8z" />
    <path d="M19 5v14" />
  </LineIcon>
)

/** A speaker with waves: hear it again. */
export const SpeakerIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <path d="M11 5 6 9H2v6h4l5 4z" />
    <path d="M15.5 8.5a5 5 0 0 1 0 7" />
    <path d="M19 5a10 10 0 0 1 0 14" />
  </LineIcon>
)

/** An arrow turning back: try again. */
export const UndoIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
  </LineIcon>
)

/** An arrow to the right: go on. */
export const ArrowRightIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <path d="M5 12h14" />
    <path d="m12 5 7 7-7 7" />
  </LineIcon>
)

/** A lightbulb: a hint. */
export const LightbulbIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
    <path d="M9 18h6" />
    <path d="M10 22h4" />
  </LineIcon>
)

/** A subtitle box with two text lines: show the English sentence. */
export const SubtitleIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <rect x="3" y="5" width="18" height="14" rx="2.5" />
    <path d="M7 10h6" />
    <path d="M7 14h10" />
  </LineIcon>
)

/** Three bars that dance: something is playing now (the animation is in the CSS, `.playing-bars`). */
export const PlayingIcon = ({ size = 24 }: IconProps) => (
  <svg className="playing-bars" width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <rect x="4" y="6" width="4" height="12" rx="1.5" />
    <rect x="10" y="3" width="4" height="18" rx="1.5" />
    <rect x="16" y="8" width="4" height="8" rx="1.5" />
  </svg>
)

/** Pencil: dictation ("chép chính tả"). */
export const PencilIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" />
    <path d="M13.5 6.5l4 4" />
  </LineIcon>
)

/** Two bars: "stopped here". */
export const PausedIcon = ({ size = 16 }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M7 5h4v14H7zM13 5h4v14h-4z" />
  </svg>
)

/**
 * The streak flame, with a number inside. Filled with the XP colour while the streak is alive, grey
 * otherwise. The number is dark green (a brand token) so it reads on the yellow in both themes.
 */
export function FlameIcon({ size = 24, number, active = true }: { size?: number; number?: number; active?: boolean }) {
  const text = number === undefined ? '' : String(number)
  const fontSize = text.length >= 3 ? 8 : text.length === 2 ? 10 : 12
  return (
    <svg width={size} height={(size * 28) / 24} viewBox="0 0 24 28" aria-hidden="true" focusable="false">
      <path
        d="M12 1.5c.6 3.2 2.6 4.6 4.3 7C18.1 11 19 13.4 19 16.5a7 7 0 0 1-14 0c0-2.1.8-3.8 2-5.3.4 1.2 1 2 1.9 2.5C8.4 9 9.7 4.2 12 1.5z"
        fill={active ? 'var(--xp)' : 'var(--line)'}
      />
      {text && (
        <text x="12" y="19" textAnchor="middle" fontSize={fontSize} fontWeight="800" fill="var(--fam-green-900)" fontFamily="var(--display)">
          {text}
        </text>
      )}
    </svg>
  )
}

/** A filled star (rewards). */
export const StarIcon = ({ size = 24 }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="var(--xp)" stroke="var(--xp)" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
    <path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z" />
  </svg>
)

/** A star to mark a favourite: outline, or filled when it is one. */
export const FavoriteIcon = ({ size, filled = false }: IconProps & { filled?: boolean }) => (
  <LineIcon size={size}>
    <path
      d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"
      fill={filled ? 'var(--xp)' : 'none'}
      stroke={filled ? 'var(--xp)' : 'currentColor'}
    />
  </LineIcon>
)

/** Magnifier (search box). */
/** A circle filled on one half: a lesson listened to halfway. */
export const InProgressIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" />
  </LineIcon>
)

/** A gear: settings. */
export const SettingsIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
    <circle cx="12" cy="12" r="3" />
  </LineIcon>
)

/** Two arrows, up and down: sort. */
export const SortIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <path d="m3 16 4 4 4-4" />
    <path d="M7 20V4" />
    <path d="m21 8-4-4-4 4" />
    <path d="M17 4v16" />
  </LineIcon>
)

export const SearchIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </LineIcon>
)

/** An eye, crossed out when `off` (a hidden item). */
export const VisibilityIcon = ({ size, off = false }: IconProps & { off?: boolean }) => (
  <LineIcon size={size}>
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
    {off && <path d="M4 4l16 16" />}
  </LineIcon>
)

/** Chevron up / down (move an item in a list). */
export const ChevronIcon = ({ size, down = false }: IconProps & { down?: boolean }) => (
  <LineIcon size={size}>
    <path d={down ? 'm6 9 6 6 6-6' : 'm6 15 6-6 6 6'} />
  </LineIcon>
)

export const ChartIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <path d="M3 3v16a2 2 0 0 0 2 2h16" />
    <path d="M18 17V9" />
    <path d="M13 17V5" />
    <path d="M8 17v-3" />
  </LineIcon>
)

export const TrophyIcon = ({ size }: IconProps) => (
  <LineIcon size={size}>
    <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
    <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
    <path d="M4 22h16" />
    <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
    <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
    <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
  </LineIcon>
)
