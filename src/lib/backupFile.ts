/** Browser side of the progress backup: share sheet or download, and reading a chosen file. */

import { backupFileName, exportProgress, MAX_BACKUP_BYTES, parseBackup, type BackupExtras, type BackupResult } from './backup.ts'
import { loadDictations, saveDictations } from './dictate.ts'
import { loadFavorites, saveFavorites } from './favorites.ts'
import { loadUiLang, saveUiLang } from './i18n.ts'
import { loadUnlocked, saveUnlocked } from './folders.ts'
import { loadListenPrefs, saveListenPrefs } from './listen.ts'
import type { Progress } from './progress.ts'
import { parseThemeMode, THEME_KEY } from './theme.ts'
import { loadVocabRead, saveVocabRead } from './vocabRead.ts'

/** What this device keeps besides the progress: stars, opened folders, listening options, unfinished dictations, theme. */
export function collectExtras(): BackupExtras {
  const theme = (() => {
    try {
      const mode = parseThemeMode(localStorage.getItem(THEME_KEY))
      return mode === 'system' ? undefined : mode
    } catch {
      return undefined
    }
  })()
  return {
    favorites: loadFavorites(),
    unlockedFolders: [...loadUnlocked()],
    listenPrefs: loadListenPrefs(),
    dictations: loadDictations(),
    vocabRead: [...loadVocabRead()],
    uiLang: loadUiLang(),
    ...(theme && { theme }),
  }
}

/** Write the imported extras to this device (the parts the file has). The page is reloaded afterwards to read them. */
export function applyExtras(extras: BackupExtras): void {
  if (extras.favorites) saveFavorites(extras.favorites)
  if (extras.unlockedFolders) saveUnlocked(new Set(extras.unlockedFolders))
  if (extras.listenPrefs) saveListenPrefs(extras.listenPrefs)
  if (extras.dictations) saveDictations(extras.dictations)
  if (extras.vocabRead) saveVocabRead(new Set(extras.vocabRead))
  if (extras.uiLang) saveUiLang(extras.uiLang)
  if (extras.theme) {
    try {
      localStorage.setItem(THEME_KEY, extras.theme)
    } catch {
      /* storage may be disabled */
    }
  }
}

export type ExportOutcome = 'shared' | 'downloaded' | 'cancelled'

/** Share sheet where files can be shared (iPhone: "Save to Files"), otherwise a normal download. */
export async function exportProgressFile(p: Progress, now: Date = new Date()): Promise<ExportOutcome> {
  const text = exportProgress(p, now, collectExtras())
  const name = backupFileName(now)
  const file = new File([text], name, { type: 'application/json' })
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name })
      return 'shared'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'
      // Sharing failed for another reason: fall back to a download below.
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
  return 'downloaded'
}

/** Read and validate a backup file chosen by the learner. */
export async function readBackupFile(file: File): Promise<BackupResult> {
  if (file.size > MAX_BACKUP_BYTES) return parseBackup('x'.repeat(MAX_BACKUP_BYTES + 1)) // same "too large" error
  try {
    return parseBackup(await file.text())
  } catch {
    return { ok: false, error: 'Không đọc được file này.', code: 'readFailed' }
  }
}
