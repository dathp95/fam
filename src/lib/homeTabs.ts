/** The three tabs of the Home screen, and which lesson "Đang học" shows. */

import { resumeDictation, type Dictations } from './dictate.ts'
import { groupStaticLessons } from './lessonGroups.ts'
import type { ListenInfo } from './progress.ts'
import type { StaticLesson } from './types.ts'

export type HomeTab = 'learning' | 'lessons' | 'menu' | 'listen' | 'recent' | 'words' | 'achievements'

type TabDef = { id: HomeTab; label: string }

/** Tabs while dictation is enabled (DICTATION_ENABLED). */
export const HOME_TABS: readonly TabDef[] = [
  { id: 'learning', label: 'Đang học' },
  { id: 'lessons', label: 'Bài tập' },
]

/** Tabs of the listening app. */
export const LISTEN_TABS: readonly TabDef[] = [
  { id: 'recent', label: 'Gần đây' },
  { id: 'menu', label: 'Thư mục' },
  { id: 'listen', label: 'Nghe' },
  { id: 'words', label: 'Từ vựng' },
  { id: 'achievements', label: 'Thành tích' },
]

export const tabsFor = (dictation: boolean): readonly TabDef[] => (dictation ? HOME_TABS : LISTEN_TABS)

/** The tab Home opens on. */
export const defaultTab = (dictation: boolean): HomeTab => (dictation ? tabsFor(dictation)[0].id : 'listen')

/** How long a half-done listen or dictation stays in the Gần đây tab: after this it is not shown any more. */
export const RECENT_DAYS = 2
const RECENT_MS = RECENT_DAYS * 864e5

/**
 * The lessons left unfinished, most recently touched first: a listen stopped part-way (a saved position) or a
 * dictation stopped part-way (a saved next sentence), each touched within the last RECENT_DAYS days (the saved
 * position or sentence itself is kept, so the lesson still continues from the other tabs). A lesson finished
 * since drops out. Ids without a lesson in `lessons` (e.g. a lesson that was removed) are skipped.
 */
export function unfinishedLessons<L extends { id: string; sentences: readonly unknown[] }>(
  lessons: L[],
  listens: Record<string, ListenInfo>,
  dictations: Dictations,
  now: number = Date.now(),
): L[] {
  const fresh = (at: number | null): number | null => (at !== null && now - at <= RECENT_MS ? at : null)
  const touched = (l: L): number | null => {
    const info = Object.hasOwn(listens, l.id) ? listens[l.id] : undefined
    const listenAt = fresh(info?.position !== undefined ? Date.parse(info.last) || 0 : null)
    const dictation = resumeDictation(dictations, l.id, l.sentences.length)
    const dictationAt = fresh(dictation ? dictation.at : null)
    if (listenAt === null) return dictationAt
    return dictationAt === null ? listenAt : Math.max(listenAt, dictationAt)
  }
  return lessons
    .map((l) => ({ l, at: touched(l) }))
    .filter((x): x is { l: L; at: number } => x.at !== null)
    .sort((a, b) => b.at - a.at)
    .map((x) => x.l)
}

/** Sort order of a lesson list: the newest (the last lesson) or the oldest (the first lesson) first. */
export type SortOrder = 'newest' | 'oldest'

/**
 * The lessons by their place in the series: the numbers in the title count as numbers ("Lesson P2" before
 * "Lesson P10"), not by the day the lesson was added or edited. `oldest` puts the first lesson first,
 * `newest` the last one. When every lesson of the list has an explicit `order` (a series whose titles carry no
 * number, like the podcasts), that position is used instead. The input is not changed.
 */
export function sortByLessonOrder<L extends { title: string; order?: number }>(lessons: readonly L[], order: SortOrder): L[] {
  const sign = order === 'newest' ? -1 : 1
  if (lessons.length > 0 && lessons.every((l) => l.order !== undefined)) return lessons.toSorted((a, b) => sign * ((a.order ?? 0) - (b.order ?? 0)))
  return lessons.toSorted((a, b) => sign * a.title.localeCompare(b.title, 'en', { numeric: true, sensitivity: 'base' }))
}

/** What a tap on the sort button does: the list order -> newest -> oldest -> the list order. */
export const nextSort = (current: SortOrder | null): SortOrder | null =>
  current === null ? 'newest' : current === 'newest' ? 'oldest' : null


/** Lessons in the order Home lists them: by level, then `order`. */
export function orderedLessons(lessons: StaticLesson[]): StaticLesson[] {
  return groupStaticLessons(lessons).flatMap((level) => level.lessons)
}

/**
 * The lesson to continue: the first one (in list order) the learner has not passed yet; when all are
 * passed, the last one. Undefined when there are no lessons.
 */
export function currentLesson(lessons: StaticLesson[], isDone: (lessonId: string) => boolean): StaticLesson | undefined {
  const list = orderedLessons(lessons)
  return list.find((l) => !isDone(l.id)) ?? list.at(-1)
}

/** Next/previous tab for ← / → on the tab bar, wrapping around. */
export function stepTab(current: HomeTab, delta: 1 | -1, tabs: readonly TabDef[] = HOME_TABS): HomeTab {
  const i = Math.max(0, tabs.findIndex((t) => t.id === current))
  return tabs[(i + delta + tabs.length) % tabs.length].id
}
