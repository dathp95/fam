/** Instrumental background tracks for the cinema mode, listed in public/music/index.json. */
export interface MusicTrack {
  id: string
  title: string
  /** File name inside public/music/. */
  file: string
  /** Where it comes from and its licence, shown as the button's tooltip. */
  credit: string
}

/** Keeps the well-formed entries of the manifest; anything else is ignored. */
export function parseMusic(raw: unknown): MusicTrack[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: MusicTrack[] = []
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue
    const { id, title, file, credit } = item as Record<string, unknown>
    if (typeof id !== 'string' || typeof title !== 'string' || typeof file !== 'string') continue
    if (!id || !title.trim() || !/^[\w][\w.-]*\.(mp3|m4a|ogg)$/i.test(file) || seen.has(id)) continue
    seen.add(id)
    out.push({ id, title: title.trim(), file, credit: typeof credit === 'string' ? credit : '' })
  }
  return out
}

/** The track after `current` (-1 = off): 0, 1, ... last, then off again. */
export function nextTrack(current: number, count: number): number {
  if (count <= 0) return -1
  return current + 1 >= count ? -1 : current + 1
}
