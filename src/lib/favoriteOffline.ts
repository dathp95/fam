/** Which audio files to keep ready for offline listening because the learner starred their lesson or folder. */

import type { Favorites } from './favorites.ts'
import { isClosed, lessonsInFolder, openLessons, type FolderDef } from './folders.ts'
import type { StaticLesson } from './types.ts'

type Item = Pick<StaticLesson, 'id' | 'folder' | 'level'>

export interface FavoriteAudio {
  /** Every file to fetch, starred lessons first, then the starred folders, without repeats. */
  urls: string[]
  /** Files of each starred folder (that is open on this device). */
  folders: Map<string, string[]>
  /** File of each starred lesson (that is in an open folder). */
  lessons: Map<string, string>
}

export function favoriteAudio<L extends Item>(
  lessons: readonly L[],
  defs: readonly FolderDef[],
  unlocked: ReadonlySet<string>,
  favorites: Favorites,
  toUrl: (lesson: L) => string,
): FavoriteAudio {
  const open = openLessons(lessons, defs, unlocked)
  const byLesson = new Map<string, string>()
  for (const id of favorites.lessons) {
    const lesson = open.find((l) => l.id === id)
    if (lesson) byLesson.set(id, toUrl(lesson))
  }
  const byFolder = new Map<string, string[]>()
  for (const name of favorites.folders) {
    if (isClosed(defs, unlocked, name)) continue // a locked folder is not fetched until it is opened
    const urls = lessonsInFolder(open, name).map(toUrl)
    if (urls.length > 0) byFolder.set(name, urls)
  }
  const urls = [...new Set([...byLesson.values(), ...[...byFolder.values()].flat()])]
  return { urls, folders: byFolder, lessons: byLesson }
}

// ---- the switch (off by default: the files cost the learner's data, and a phone cannot tell wifi from mobile data)

const KEY = 'fam.offlineFavorites'

export function loadOfflineFavorites(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function saveOfflineFavorites(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? '1' : '0')
  } catch {
    /* storage unavailable: the switch is lost on reload */
  }
}
