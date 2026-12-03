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

/** The track to play when the music is turned on: the one after the last played, so each turn-on is a new track. */
export function pickTrack(last: number, count: number): number {
  return count <= 0 ? -1 : (last + 1) % count
}

export const MUSIC_VOLUME_KEY = 'fam.music.volume'
export const DEFAULT_MUSIC_VOLUME = 1

export function parseMusicVolume(raw: unknown): number {
  const n = typeof raw === 'string' ? Number(raw) : typeof raw === 'number' ? raw : NaN
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : DEFAULT_MUSIC_VOLUME
}

export function loadMusicVolume(): number {
  try {
    return parseMusicVolume(localStorage.getItem(MUSIC_VOLUME_KEY))
  } catch {
    return DEFAULT_MUSIC_VOLUME
  }
}

export function saveMusicVolume(volume: number): void {
  try {
    localStorage.setItem(MUSIC_VOLUME_KEY, String(volume))
  } catch {
    /* private mode: the volume just is not kept */
  }
}
