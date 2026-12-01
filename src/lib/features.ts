/** Feature switches for the current development stage. */

import { sha256Hex } from './sha256.ts'

/**
 * Show "Chọn nguồn bài" (uploading your own files, other sources) to everyone.
 * Off for now: only an admin adds lessons. Set to true to bring it back for all learners.
 */
export const SOURCE_PICKER_ENABLED = false

/**
 * Dictation (Practice, Result, XP per answer, pictures, albums) is hidden for now: FAM is a listening
 * app. The code and its tests stay in the repo; set this to true to bring the old Home back.
 */
export const DICTATION_ENABLED: boolean = false

/** SHA-256 of the admin key, so the key itself is not written in the code. Change it by hashing the new key. */
export const ADMIN_KEY_HASH = '65e336605f29a340a426c79659a3111ba7952fbc15d464e67ed0b559efbed939'

/**
 * True when the query string is `?admin=<the admin key>` (the bare "?admin" no longer works).
 * A convenience, not security: the admin tools also only exist on the dev server (see isAdminMode).
 */
export const hasAdminParam = (search: string, keyHash: string = ADMIN_KEY_HASH): boolean => {
  const key = new URLSearchParams(search).get('admin')
  return key !== null && key !== '' && sha256Hex(key) === keyHash
}

/**
 * Admin tools (source picker, edit/delete catalog lessons, publish to the catalog) exist only on the
 * dev server: `dev` is `import.meta.env.DEV`, false in every production build, so `?admin` does
 * nothing on a deployed site or on another machine. Components that must vanish from the bundle
 * write `import.meta.env.DEV && hasAdminParam(...)` inline, so the bundler can drop the code.
 */
export const isAdminMode = (search: string, dev: boolean = import.meta.env.DEV, keyHash: string = ADMIN_KEY_HASH): boolean =>
  dev && hasAdminParam(search, keyHash)

/** Whether Home shows the source picker (and the "Bài của bạn" section even when it is empty). */
export function isSourcePickerVisible(
  search: string,
  enabled: boolean = SOURCE_PICKER_ENABLED,
  dev: boolean = import.meta.env.DEV,
  keyHash: string = ADMIN_KEY_HASH,
): boolean {
  return enabled || isAdminMode(search, dev, keyHash)
}
