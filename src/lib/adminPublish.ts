/** Client of the dev-only publish bridge (scripts/admin-publish.ts). Only called from guarded dev code. */

import type { StaticLesson } from './types.ts'

export type PublishResult =
  | { ok: true; id: string; action: 'added' | 'replaced'; audio: string }
  | { ok: false; error: string; /** The lesson id is already in the catalog: offer "Thay bài cũ". */ exists: boolean }

/**
 * POST the lesson to the dev server, which runs `process_lesson.py --import-json -`. Never throws:
 * network and parsing problems come back as `{ ok: false, error }` in Vietnamese.
 */
export async function publishLesson(
  lesson: StaticLesson,
  force = false,
  fetchFn: typeof fetch = fetch,
  base: string = import.meta.env.BASE_URL,
): Promise<PublishResult> {
  // The path is built here, not in a top-level constant, so a production build drops it with the caller.
  const url = `${base.endsWith('/') ? base : base + '/'}__admin/publish-lesson`
  try {
    const res = await fetchFn(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lesson, force }),
    })
    const data: unknown = await res.json().catch(() => null)
    if (typeof data !== 'object' || data === null || typeof (data as { ok?: unknown }).ok !== 'boolean') {
      return { ok: false, error: `Máy chủ dev trả về dữ liệu lạ (HTTP ${res.status}).`, exists: false }
    }
    const answer = data as { ok: boolean; id?: unknown; action?: unknown; audio?: unknown; error?: unknown; exists?: unknown }
    if (answer.ok && res.ok && typeof answer.id === 'string') {
      return {
        ok: true,
        id: answer.id,
        action: answer.action === 'replaced' ? 'replaced' : 'added',
        audio: typeof answer.audio === 'string' ? answer.audio : '',
      }
    }
    return {
      ok: false,
      error: typeof answer.error === 'string' && answer.error ? answer.error : `Không đưa được bài vào danh mục (HTTP ${res.status}).`,
      exists: answer.exists === true,
    }
  } catch {
    return { ok: false, error: 'Không gọi được máy chủ dev. Hãy chạy bằng npm run dev (không phải bản build).', exists: false }
  }
}

export type DeleteResult = { ok: true; id: string } | { ok: false; error: string }

/** POST {id} to the dev server, which runs `process_lesson.py --delete-lesson`. Never throws. */
export async function deleteCatalogLesson(
  id: string,
  fetchFn: typeof fetch = fetch,
  base: string = import.meta.env.BASE_URL,
): Promise<DeleteResult> {
  const url = `${base.endsWith('/') ? base : base + '/'}__admin/delete-lesson`
  try {
    const res = await fetchFn(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    })
    const data: unknown = await res.json().catch(() => null)
    if (typeof data !== 'object' || data === null || typeof (data as { ok?: unknown }).ok !== 'boolean') {
      return { ok: false, error: `Máy chủ dev trả về dữ liệu lạ (HTTP ${res.status}).` }
    }
    const answer = data as { ok: boolean; id?: unknown; error?: unknown }
    if (answer.ok && res.ok && typeof answer.id === 'string') return { ok: true, id: answer.id }
    return {
      ok: false,
      error: typeof answer.error === 'string' && answer.error ? answer.error : `Không xóa được bài khỏi danh mục (HTTP ${res.status}).`,
    }
  } catch {
    return { ok: false, error: 'Không gọi được máy chủ dev. Hãy chạy bằng npm run dev (không phải bản build).' }
  }
}

export type MoveResult = { ok: true } | { ok: false; error: string }

/** Move a lesson to the top or the bottom of its folder (or one step up / down): the dev server runs `process_lesson.py --move-lesson`. Never throws. */
export async function moveCatalogLesson(
  id: string,
  to: 'top' | 'bottom' | 'up' | 'down',
  fetchFn: typeof fetch = fetch,
  base: string = import.meta.env.BASE_URL,
): Promise<MoveResult> {
  const url = `${base.endsWith('/') ? base : base + '/'}__admin/move-lesson`
  try {
    const res = await fetchFn(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, to }) })
    const data: unknown = await res.json().catch(() => null)
    const answer = typeof data === 'object' && data !== null ? (data as { ok?: unknown; error?: unknown }) : {}
    if (res.ok && answer.ok === true) return { ok: true }
    return { ok: false, error: typeof answer.error === 'string' && answer.error ? answer.error : `Không đổi được chỗ của bài (HTTP ${res.status}).` }
  } catch {
    return { ok: false, error: 'Không gọi được máy chủ dev. Hãy chạy bằng npm run dev (không phải bản build).' }
  }
}

export type UploadResult = { ok: true } | { ok: false; error: string }

/** Send the lesson's audio to the dev server, which saves it as inbox/lessons/<id>.mp3. Never throws. */
export async function uploadLessonAudio(
  id: string,
  audio: Blob,
  fetchFn: typeof fetch = fetch,
  base: string = import.meta.env.BASE_URL,
): Promise<UploadResult> {
  const url = `${base.endsWith('/') ? base : base + '/'}__admin/upload-audio?id=${encodeURIComponent(id)}`
  try {
    const res = await fetchFn(url, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: audio })
    const data: unknown = await res.json().catch(() => null)
    if (res.ok && typeof data === 'object' && data !== null && (data as { ok?: unknown }).ok === true) return { ok: true }
    const error = typeof data === 'object' && data !== null ? (data as { error?: unknown }).error : undefined
    return { ok: false, error: typeof error === 'string' && error ? error : `Không gửi được file audio (HTTP ${res.status}).` }
  } catch {
    return { ok: false, error: 'Không gọi được máy chủ dev. Hãy chạy bằng npm run dev (không phải bản build).' }
  }
}

export type FolderResult = { ok: true; locked: boolean } | { ok: false; error: string }

async function postFolder(
  body: { name: string; password?: string | null; hidden?: boolean; swap_with?: string },
  failure: string,
  fetchFn: typeof fetch,
  base: string,
): Promise<FolderResult> {
  const url = `${base.endsWith('/') ? base : base + '/'}__admin/set-folder`
  try {
    const res = await fetchFn(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const data: unknown = await res.json().catch(() => null)
    const answer = typeof data === 'object' && data !== null ? (data as { ok?: unknown; locked?: unknown; error?: unknown }) : {}
    if (res.ok && answer.ok === true) return { ok: true, locked: answer.locked === true }
    return { ok: false, error: typeof answer.error === 'string' && answer.error ? answer.error : `${failure} (HTTP ${res.status}).` }
  } catch {
    return { ok: false, error: 'Không gọi được máy chủ dev. Hãy chạy bằng npm run dev (không phải bản build).' }
  }
}

/** Swap the places of two folders in the list (the order of index.json is the order of the app). Never throws. */
export const swapFolders = (name: string, other: string, fetchFn: typeof fetch = fetch, base: string = import.meta.env.BASE_URL): Promise<FolderResult> =>
  postFolder({ name, swap_with: other }, 'Không đổi được chỗ của thư mục', fetchFn, base)

/** Hide (true) or show (false) a folder on the website; the password is left as it is. Never throws. */
export const setFolderHidden = (name: string, hidden: boolean, fetchFn: typeof fetch = fetch, base: string = import.meta.env.BASE_URL): Promise<FolderResult> =>
  postFolder({ name, hidden }, 'Không đổi được trạng thái ẩn của thư mục', fetchFn, base)

/** Set (password string) or remove (null) the password of a folder in index.json. Never throws. */
export async function setFolderPassword(
  name: string,
  password: string | null,
  fetchFn: typeof fetch = fetch,
  base: string = import.meta.env.BASE_URL,
): Promise<FolderResult> {
  const url = `${base.endsWith('/') ? base : base + '/'}__admin/set-folder`
  try {
    const res = await fetchFn(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, password }) })
    const data: unknown = await res.json().catch(() => null)
    const answer = typeof data === 'object' && data !== null ? (data as { ok?: unknown; locked?: unknown; error?: unknown }) : {}
    if (res.ok && answer.ok === true) return { ok: true, locked: answer.locked === true }
    return { ok: false, error: typeof answer.error === 'string' && answer.error ? answer.error : `Không đặt được mật khẩu thư mục (HTTP ${res.status}).` }
  } catch {
    return { ok: false, error: 'Không gọi được máy chủ dev. Hãy chạy bằng npm run dev (không phải bản build).' }
  }
}
