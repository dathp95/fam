/** A small circle that fills while audio is fetched for offline listening; full with a tick = ready. */
export function OfflineRing({ fill, status, size = 20, solid = false }: { fill: number; status: 'running' | 'done' | 'failed'; size?: number; solid?: boolean }) {
  if (solid && status === 'done') {
    // A filled green circle with a tick: this one can be played with no network.
    return (
      <svg className="offline-ring-svg solid" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
        <circle className="ring-solid" cx="12" cy="12" r="11" />
        <path className="ring-check-on" d="M7.5 12.5l3 3 6-6.5" />
      </svg>
    )
  }
  const shown = status === 'done' ? 1 : Math.min(1, Math.max(0, fill))
  return (
    <svg className={`offline-ring-svg ${status}`} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <circle className="ring-track" cx="12" cy="12" r="9" />
      <circle className="ring-fill" cx="12" cy="12" r="9" pathLength="100" strokeDasharray={`${Math.round(shown * 100)} 100`} transform="rotate(-90 12 12)" />
      {status === 'done' && <path className="ring-check" d="M8 12.5l2.7 2.7L16 9.5" />}
    </svg>
  )
}
