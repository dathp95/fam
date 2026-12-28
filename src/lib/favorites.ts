/**
 * Favourites: folders and lessons the learner starred. They are listed first. Kept on this device only
 * (localStorage), like the unlocked folders.
 */

export interface Favorites {
  folders: string[]
  lessons: string[]
  /** Starred words of the Từ vựng tab, lower case. */
  words: string[]
}

export const EMPTY_FAVORITES: Favorites = { folders: [], lessons: [], words: [] }

const KEY = 'fam.favorites'
const MAX = 500
const MAX_WORDS = 5000

const strings = (v: unknown, max = MAX): string[] =>
  Array.isArray(v) ? [...new Set((v as unknown[]).filter((x): x is string => typeof x === 'string' && x !== ''))].slice(0, max) : []

export function parseFavorites(raw: string | null): Favorites {
  if (!raw) return EMPTY_FAVORITES
  try {
    const data: unknown = JSON.parse(raw)
    if (typeof data !== 'object' || data === null) return EMPTY_FAVORITES
    const rec = data as Record<string, unknown>
    return { folders: strings(rec.folders), lessons: strings(rec.lessons), words: strings(rec.words, MAX_WORDS) }
  } catch {
    return EMPTY_FAVORITES
  }
}

export function loadFavorites(): Favorites {
  try {
    return parseFavorites(localStorage.getItem(KEY))
  } catch {
    return EMPTY_FAVORITES
  }
}

export function saveFavorites(f: Favorites): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(f))
  } catch {
    /* storage unavailable: the stars are lost on reload */
  }
}

const flip = (list: readonly string[], name: string): string[] => (list.includes(name) ? list.filter((x) => x !== name) : [...list, name])

export const toggleFolder = (f: Favorites, name: string): Favorites => ({ ...f, folders: flip(f.folders, name) })
export const toggleWord = (f: Favorites, word: string): Favorites => ({ ...f, words: flip(f.words, word.trim().toLowerCase()) })
export const toggleLesson = (f: Favorites, id: string): Favorites => ({ ...f, lessons: flip(f.lessons, id) })

/** The favourites first, each part keeping its own order. */
export function favoritesFirst<T>(items: readonly T[], isFavorite: (item: T) => boolean): T[] {
  return [...items.filter(isFavorite), ...items.filter((i) => !isFavorite(i))]
}
