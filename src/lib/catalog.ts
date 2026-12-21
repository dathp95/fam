/** Catalogs of built-in lessons (public/lessons/index.json plus one <folder>.json per folder): loading and runtime validation. */

import { isAdminMode } from './features.ts'
import { cleanFolderName, parseFolders, type FolderDef } from './folders.ts'
import { parseVocab } from './vocab.ts'
import { parseSubs } from './subtitles.ts'
import { LEVELS, type StaticLesson, type TimedSentence, type VocabItem } from './types.ts'

export interface Catalog {
  lessons: StaticLesson[]
  /** Human-readable notes about entries that were skipped. */
  warnings: string[]
}

export interface LoadedCatalog extends Catalog {
  /** Folders named in the lessons file (passwords live here). */
  folders: FolderDef[]
  /** Set when the lessons file could not be loaded at all (network or JSON error). */
  error: string | null
}

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string }

/** Catalog files, relative to public/ (and to BASE_URL at runtime). */
export const LESSONS_INDEX = 'lessons/index.json'

const SUPPORTED_VERSION = 1
const TIME_TOLERANCE = 0.01

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** Non-empty trimmed string, else null. */
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error })

/** Join BASE_URL and a catalog-relative path ("lessons/voa/l01.mp3"). */
export function assetUrl(path: string, base: string = import.meta.env.BASE_URL): string {
  const root = base.endsWith('/') ? base : base + '/'
  return root + path.replace(/^(?:\.?\/)+/, '')
}

/**
 * Where a catalog lesson's audio is fetched from. The service worker keeps audio by URL and never asks again, so a
 * file replaced under the same name (the lesson was re-made) would play the OLD audio under the NEW text. The version
 * in the query changes with the lesson (its creation time and exact length), so a re-made lesson is a new file for it.
 */
export function lessonAudioUrl(lesson: Pick<StaticLesson, 'audioUrl' | 'duration' | 'createdAt'>, base?: string): string {
  const version = `${lesson.createdAt.toString(36)}-${Math.round(lesson.duration * 1000).toString(36)}`
  return `${assetUrl(lesson.audioUrl, base)}?v=${version}`
}

function parseSentences(raw: unknown, lessonId: string, duration: number): ParseResult<TimedSentence[]> {
  if (!Array.isArray(raw) || raw.length === 0) return fail('thiếu danh sách câu (sentences).')
  const seen = new Set<string>()
  const out: TimedSentence[] = []
  for (let i = 0; i < raw.length; i++) {
    const s: unknown = raw[i]
    const n = i + 1
    if (!isRecord(s)) return fail(`câu ${n} sai định dạng.`)
    const body = text(s.text)
    if (!body) return fail(`câu ${n} chưa có chữ (text).`)
    if (!finite(s.start) || !finite(s.end)) return fail(`câu ${n} thiếu start/end dạng số.`)
    if (s.start < 0 || s.end <= s.start || s.end > duration + TIME_TOLERANCE) {
      return fail(`câu ${n} có thời gian không hợp lệ (cần 0 ≤ start < end ≤ duration).`)
    }
    const id = text(s.id) ?? `${lessonId}-${n}`
    if (seen.has(id)) return fail(`câu ${n} trùng id "${id}".`)
    seen.add(id)
    const subs = parseSubs(s.subs, s.vi) // `vi` is the older single-language field
    const pinyin = text(s.pinyin)
    out.push({ id, text: body, ...(pinyin && { pinyin }), ...(subs && { subs }), start: s.start, end: s.end })
  }
  return { ok: true, value: out }
}

/** Validate one lesson from JSON. Optional fields get defaults (langId "en", createdAt 0). */
export function parseStaticLesson(raw: unknown): ParseResult<StaticLesson> {
  if (!isRecord(raw)) return fail('không phải một đối tượng.')
  if (raw.kind !== 'static') return fail('kind phải là "static".')
  const id = text(raw.id)
  if (!id) return fail('thiếu id.')
  const title = text(raw.title)
  if (!title) return fail('thiếu title.')
  const audioUrl = text(raw.audioUrl)
  if (!audioUrl) return fail('thiếu audioUrl.')
  if (!finite(raw.duration) || raw.duration <= 0) return fail('duration phải là số dương (giây).')
  const level = LEVELS.find((l) => l === raw.level)
  if (!level) return fail(`level phải là ${LEVELS.join(' hoặc ')}.`)
  if (!isRecord(raw.source)) return fail('thiếu source.')
  const name = text(raw.source.name)
  const url = text(raw.source.url)
  const license = text(raw.source.license)
  if (!name || !url || !license) return fail('source cần đủ name, url và license.')

  let folder: string | undefined
  if (raw.folder !== undefined) {
    const f = cleanFolderName(raw.folder)
    if (!f) return fail('folder phải là tên thư mục từ 1 đến 30 ký tự.')
    folder = f
  }

  let vocab: VocabItem[] | undefined
  if (raw.vocab !== undefined) {
    const v = parseVocab(raw.vocab)
    if (!v.ok) return fail(v.error)
    if (v.value.length > 0) vocab = v.value
  }

  let order: number | undefined
  if (raw.order !== undefined) {
    if (!finite(raw.order) || !Number.isInteger(raw.order) || raw.order < 1) {
      return fail('order phải là số nguyên từ 1 trở lên.')
    }
    order = raw.order
  }

  const sentences = parseSentences(raw.sentences, id, raw.duration)
  if (!sentences.ok) return sentences

  return {
    ok: true,
    value: {
      id,
      kind: 'static',
      title,
      langId: text(raw.langId) ?? 'en',
      createdAt: finite(raw.createdAt) ? raw.createdAt : 0,
      audioUrl,
      duration: raw.duration,
      sentences: sentences.value,
      level,
      source: { name, url, license },
      ...(order !== undefined && { order }),
      ...(folder !== undefined && { folder }),
      ...(vocab !== undefined && { vocab }),
    },
  }
}

export interface LessonsFile {
  lessons: StaticLesson[]
  warnings: string[]
  /** Only present when the file has a valid "folders" list. */
  folders?: FolderDef[]
}

/** Shared checks for a catalog file: object, version 1, array under `key`. Returns the array or a warning. */
function listOf(raw: unknown, key: 'lessons', what: string): { list: unknown[] } | { warning: string } {
  if (!isRecord(raw)) return { warning: `${what} không đúng định dạng.` }
  if (raw.version !== SUPPORTED_VERSION) {
    return { warning: `Phiên bản ${what.toLowerCase()} không được hỗ trợ (cần version ${SUPPORTED_VERSION}).` }
  }
  const list = raw[key]
  if (!Array.isArray(list)) return { warning: `${what} thiếu mảng "${key}".` }
  return { list: list as unknown[] }
}

const idOf = (item: unknown): string | null => (isRecord(item) ? text(item.id) : null)

/**
 * Validate the lessons file (public/lessons/index.json); invalid or duplicate lessons are skipped
 * and listed in warnings. Legacy "series" and "pictures" keys are ignored.
 */
export function parseLessonsFile(raw: unknown): LessonsFile {
  const found = listOf(raw, 'lessons', 'Danh mục bài')
  if ('warning' in found) return { lessons: [], warnings: [found.warning] }
  const warnings: string[] = []
  const lessons: StaticLesson[] = []
  const ids = new Set<string>()
  found.list.forEach((item, i) => {
    const label = `Bài #${i + 1}${idOf(item) ? ` (${idOf(item)})` : ''}`
    const parsed = parseStaticLesson(item)
    if (!parsed.ok) {
      warnings.push(`${label}: ${parsed.error}`)
    } else if (ids.has(parsed.value.id)) {
      warnings.push(`${label}: trùng id, đã bỏ qua.`)
    } else {
      ids.add(parsed.value.id)
      lessons.push(parsed.value)
    }
  })
  const folders = parseFolders(isRecord(raw) ? raw.folders : undefined)
  return { lessons, warnings, ...(folders.length > 0 && { folders }) }
}

const LOAD_ERROR = 'Không tải được danh sách bài có sẵn. Bạn vẫn có thể dùng bài mẫu hoặc tải file của bạn.'

async function fetchJson(path: string): Promise<unknown> {
  const res = await fetch(assetUrl(path))
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

/** The file of a folder: a plain name next to index.json, never a path. */
export const FOLDER_FILE = /^[a-z0-9][a-z0-9-]*\.json$/

/**
 * Load the lessons. index.json is either the old single file (a "lessons" list) or a list of folders
 * (`folders: [{ name, file?, lock? }]`) whose lessons live in `lessons/<file>`; the files are fetched
 * in parallel and merged in the order of the folders. A folder file that fails only costs its own lessons
 * (a warning); a failing index.json rejects. The files of hidden folders are not fetched (learners never see
 * them), unless `includeHidden` (the admin).
 */
export async function loadLessons(
  fetchJsonFn: (path: string) => Promise<unknown> = fetchJson,
  includeHidden = false,
): Promise<LessonsFile> {
  const index = await fetchJsonFn(LESSONS_INDEX)
  if (!isRecord(index) || Array.isArray(index.lessons)) return parseLessonsFile(index)
  const folders = parseFolders(index.folders)
  const files = (Array.isArray(index.folders) ? (index.folders as unknown[]) : [])
    .map((f) => (isRecord(f) && typeof f.file === 'string' && (includeHidden || f.hidden !== true) ? f.file : null))
    .filter((f): f is string => f !== null)
  const warnings: string[] = []
  const parts = await Promise.allSettled(files.map((file) => (FOLDER_FILE.test(file) ? fetchJsonFn(`lessons/${file}`) : Promise.reject(new Error('bad file name')))))
  const lessons: StaticLesson[] = []
  const ids = new Set<string>()
  parts.forEach((part, i) => {
    if (part.status === 'rejected') {
      warnings.push(`Không đọc được file thư mục ${files[i]}.`)
      return
    }
    const parsed = parseLessonsFile(part.value)
    warnings.push(...parsed.warnings.map((w) => `${files[i]}: ${w}`))
    for (const lesson of parsed.lessons) {
      if (ids.has(lesson.id)) warnings.push(`${files[i]}: bài ${lesson.id} trùng id, đã bỏ qua.`)
      else {
        ids.add(lesson.id)
        lessons.push(lesson)
      }
    }
  })
  return { lessons, warnings, ...(folders.length > 0 && { folders }) }
}

/** Load and validate the lessons. Never throws: a failure sets `error` and leaves the lessons empty. */
export async function loadCatalog(): Promise<LoadedCatalog> {
  const warnings: string[] = []
  let lessons: StaticLesson[] = []
  let folders: FolderDef[] = []
  let error: string | null = null
  try {
    const loaded = await loadLessons(fetchJson, typeof window !== 'undefined' && isAdminMode(window.location.search))
    lessons = loaded.lessons
    folders = loaded.folders ?? []
    warnings.push(...loaded.warnings)
  } catch {
    error = LOAD_ERROR
  }
  return { lessons, folders, warnings, error }
}
