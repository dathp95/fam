/** Pure helpers of the listening mode. */

/** Seconds as "m:ss" (e.g. 95 -> "1:35"); bad input gives "0:00". */
export function formatDuration(seconds: number): string {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds) : 0
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}
