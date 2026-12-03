/** Export / import of the learner's progress as a small JSON file (pure; the UI does the file work). */

import { parseDictations, type Dictations } from './dictate.ts'
import { parseFavorites, type Favorites } from './favorites.ts'
import { parseUnlocked } from './folders.ts'
import { parseUiLang, type UiLang } from './i18n.ts'
import { parseListenPrefs, type ListenPrefs } from './listen.ts'
import { parseProgress, type Progress } from './progress.ts'
import { parseVocabRead } from './vocabRead.ts'

export const BACKUP_APP = 'fam'
export const BACKUP_KIND = 'progress'
export const BACKUP_VERSION = 1
/** Larger files are refused before parsing (a real backup is a few KB). */
export const MAX_BACKUP_BYTES = 1024 * 1024

/**
 * What else the learner keeps on this device (all optional; the file is still version 1: an app that
 * does not know `extras` just ignores it). A missing key leaves that setting of the device untouched.
 */
export interface BackupExtras {
  favorites?: Favorites
  /** Names of the folders this device has opened with their password. */
  unlockedFolders?: string[]
  listenPrefs?: ListenPrefs
  dictations?: Dictations
  /** Ids of the lessons whose vocabulary was read to the end. */
  vocabRead?: string[]
  /** Language of the app's own text. */
  uiLang?: UiLang
  /** Only an explicit choice; "follow the system" is not stored. */
  theme?: 'light' | 'dark'
}

/** Why a backup file was refused; the screen shows the message of this code in the learner's language. */
export type BackupErrorCode = 'errTooBig' | 'errNotJson' | 'errNotBackup' | 'errVersion' | 'errNewer' | 'errNoProgress'

export type BackupResult = { ok: true; progress: Progress; extras?: BackupExtras } | { ok: false; error: string; code: BackupErrorCode | 'readFailed' }

const fail = (code: BackupErrorCode, error: string): { ok: false; error: string; code: BackupErrorCode } => ({ ok: false, error, code })

/** The backup file content (pretty-printed JSON). */
export function exportProgress(p: Progress, now: Date = new Date(), extras?: BackupExtras): string {
  return (
    JSON.stringify(
      {
        app: BACKUP_APP,
        kind: BACKUP_KIND,
        version: BACKUP_VERSION,
        exportedAt: now.toISOString(),
        progress: p,
        ...(extras && { extras }),
      },
      null,
      2,
    ) + '\n'
  )
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** The `extras` of a backup file, each part sanitised like data read from localStorage; bad parts are left out. Never throws. */
export function parseExtras(raw: unknown): BackupExtras | undefined {
  if (!isRecord(raw)) return undefined
  const out: BackupExtras = {}
  if (isRecord(raw.favorites)) out.favorites = parseFavorites(JSON.stringify(raw.favorites))
  if (Array.isArray(raw.unlockedFolders)) out.unlockedFolders = [...parseUnlocked(JSON.stringify(raw.unlockedFolders))]
  if (isRecord(raw.listenPrefs)) out.listenPrefs = parseListenPrefs(raw.listenPrefs)
  if (isRecord(raw.dictations)) out.dictations = parseDictations(raw.dictations)
  if (Array.isArray(raw.vocabRead)) out.vocabRead = [...parseVocabRead(JSON.stringify(raw.vocabRead))]
  const uiLang = parseUiLang(raw.uiLang)
  if (uiLang) out.uiLang = uiLang
  if (raw.theme === 'light' || raw.theme === 'dark') out.theme = raw.theme
  return Object.keys(out).length > 0 ? out : undefined
}

/** "fam-progress-2026-11-15.json" (local date). */
export function backupFileName(now: Date = new Date()): string {
  return `fam-progress-${now.toLocaleDateString('en-CA')}.json`
}

/** Validate a backup file's text. The progress is sanitised the same way as data read from localStorage. */
export function parseBackup(text: string): BackupResult {
  if (new TextEncoder().encode(text).length > MAX_BACKUP_BYTES) {
    return fail('errTooBig', 'File quá lớn (tối đa 1 MB). Đây không phải file sao lưu của FAM.')
  }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return fail('errNotJson', 'File không đọc được: không phải JSON hợp lệ.')
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return fail('errNotBackup', 'Đây không phải file sao lưu tiến độ của FAM.')
  }
  const file = raw as Record<string, unknown>
  if (file.app !== BACKUP_APP || file.kind !== BACKUP_KIND) {
    return fail('errNotBackup', 'Đây không phải file sao lưu tiến độ của FAM.')
  }
  if (typeof file.version !== 'number' || !Number.isInteger(file.version) || file.version < 1) {
    return fail('errVersion', 'File sao lưu thiếu hoặc sai số phiên bản.')
  }
  if (file.version > BACKUP_VERSION) {
    return fail('errNewer', 'File sao lưu được tạo bởi phiên bản FAM mới hơn. Hãy cập nhật ứng dụng rồi thử lại.')
  }
  if (typeof file.progress !== 'object' || file.progress === null || Array.isArray(file.progress)) {
    return fail('errNoProgress', 'File sao lưu không có dữ liệu tiến độ.')
  }
  const extras = parseExtras(file.extras)
  return { ok: true, progress: parseProgress(file.progress), ...(extras && { extras }) }
}
