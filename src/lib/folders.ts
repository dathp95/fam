/**
 * Folders of the lesson list ("Menu" tab). Every lesson is in exactly one folder: the `folder` the admin
 * typed, otherwise its level (A1, A2). A folder can have a password. That is a soft lock: the app hides
 * the lessons until the password is typed, but the catalog and audio files themselves are public.
 */

import { sha256Hex } from './sha256.ts'
import { LEVELS, type StaticLesson } from './types.ts'

export interface FolderLock {
  salt: string
  /** sha256 hex of `salt + password`. */
  hash: string
}

/** A folder named in the catalog's "folders" list (needed for a password; others exist through their lessons). */
export interface FolderDef {
  name: string
  lock?: FolderLock
  /** The admin hid it: learners do not see the folder or its lessons (the files stay public). */
  hidden?: boolean
}

export const MAX_FOLDER_NAME = 30

/** A folder name: trimmed, 1..MAX_FOLDER_NAME characters, no control characters; else null. */
export function cleanFolderName(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const v = value.trim().replace(/\s+/g, ' ')
  // eslint-disable-next-line no-control-regex
  return v.length >= 1 && v.length <= MAX_FOLDER_NAME && !/[\u0000-\u001f]/.test(v) ? v : null
}

const same = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase()

/** The folder a lesson is shown in. */
export const folderOf = (lesson: Pick<StaticLesson, 'folder' | 'level'>): string => lesson.folder ?? lesson.level

export const hashPassword = (salt: string, password: string): string => sha256Hex(salt + password)

export const makeLock = (salt: string, password: string): FolderLock => ({ salt, hash: hashPassword(salt, password) })

export const checkPassword = (lock: FolderLock, password: string): boolean => hashPassword(lock.salt, password) === lock.hash

/** Validate the "folders" list of the catalog; bad entries are skipped. */
export function parseFolders(raw: unknown): FolderDef[] {
  if (!Array.isArray(raw)) return []
  const out: FolderDef[] = []
  for (const item of raw as unknown[]) {
    if (typeof item !== 'object' || item === null) continue
    const rec = item as Record<string, unknown>
    const name = cleanFolderName(rec.name)
    if (!name || out.some((f) => same(f.name, name))) continue
    const hidden = rec.hidden === true ? { hidden: true } : {}
    const lock = rec.lock
    if (typeof lock === 'object' && lock !== null) {
      const { salt, hash } = lock as Record<string, unknown>
      if (typeof salt === 'string' && salt && typeof hash === 'string' && /^[0-9a-f]{64}$/.test(hash)) {
        out.push({ name, lock: { salt, hash }, ...hidden })
        continue
      }
    }
    out.push({ name, ...hidden })
  }
  return out
}

export interface FolderInfo {
  name: string
  count: number
  /** Has a password. */
  locked: boolean
  /** Hidden by the admin (only listed when the admin asks for everything). */
  hidden: boolean
}

const defOf = (defs: readonly FolderDef[], name: string) => defs.find((d) => same(d.name, name))

/**
 * The folders to list: in the order of the catalog's folder list (the admin can move them), then the
 * levels (A1, A2 ...) it does not name, then any other folder in order of first use. Folders with no lessons are left out,
 * unless `admin`, which also lists the empty folders (made before any lesson is put in them) and the hidden
 * ones; learners never get a hidden folder.
 */
export function listFolders(lessons: readonly StaticLesson[], defs: readonly FolderDef[], admin = false): FolderInfo[] {
  const names: string[] = []
  const add = (n: string) => {
    if (!names.some((x) => same(x, n))) names.push(n)
  }
  for (const d of defs) add(d.name)
  for (const level of LEVELS) if (lessons.some((l) => same(folderOf(l), level))) add(level)
  for (const l of lessons) add(folderOf(l))
  return names
    .map((name) => {
      const inside = lessons.filter((l) => same(folderOf(l), name))
      return { name: defOf(defs, name)?.name ?? (inside[0] ? folderOf(inside[0]) : name), count: inside.length, locked: defOf(defs, name)?.lock !== undefined, hidden: defOf(defs, name)?.hidden === true }
    })
    .filter((f) => admin || (f.count > 0 && !f.hidden))
}

/** Lessons of one folder (compared ignoring case), in the given order. */
export const lessonsInFolder = <L extends Pick<StaticLesson, 'folder' | 'level'>>(lessons: readonly L[], name: string): L[] =>
  lessons.filter((l) => same(folderOf(l), name))

/**
 * What this device saves when a folder is unlocked: the folder name together with the hash of the password at that moment.
 * When the admin sets a new password the hash differs, so the saved token no longer matches and the folder is locked again.
 */
export const unlockToken = (def: Pick<FolderDef, 'name' | 'lock'>): string => `${def.name.toLocaleLowerCase()}::${def.lock?.hash ?? ''}`

/** Whether a folder is closed: hidden by the admin, or it has a password and this device has not unlocked that password. */
export const isClosed = (defs: readonly FolderDef[], unlocked: ReadonlySet<string>, name: string): boolean => {
  const def = defOf(defs, name)
  return def?.hidden === true || (def?.lock !== undefined && !unlocked.has(unlockToken(def)))
}

/** The lessons the learner may see: those of folders that are not closed. */
export const openLessons = <L extends Pick<StaticLesson, 'folder' | 'level'>>(
  lessons: readonly L[],
  defs: readonly FolderDef[],
  unlocked: ReadonlySet<string>,
): L[] => lessons.filter((l) => !isClosed(defs, unlocked, folderOf(l)))

// ---- which folders this device has unlocked

const UNLOCK_KEY = 'fam.folders.unlocked'

export function parseUnlocked(raw: string | null): Set<string> {
  if (!raw) return new Set()
  try {
    const data: unknown = JSON.parse(raw)
    return new Set(Array.isArray(data) ? (data as unknown[]).filter((x): x is string => typeof x === 'string') : [])
  } catch {
    return new Set()
  }
}

export function loadUnlocked(): Set<string> {
  try {
    return parseUnlocked(localStorage.getItem(UNLOCK_KEY))
  } catch {
    return new Set()
  }
}

export function saveUnlocked(names: ReadonlySet<string>): void {
  try {
    localStorage.setItem(UNLOCK_KEY, JSON.stringify([...names]))
  } catch {
    /* storage unavailable: the folder is simply locked again next time */
  }
}
