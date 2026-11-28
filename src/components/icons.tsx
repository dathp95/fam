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

/** Two bars: "stopped here". */
export const PausedIcon = ({ size = 16 }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M7 5h4v14H7zM13 5h4v14h-4z" />
  </svg>
)
