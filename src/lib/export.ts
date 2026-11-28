/** Build a StaticLesson (for public/lessons/index.json) from the review screen, and download it. */

import { cleanFolderName } from './folders.ts'
import { parseStaticLesson, type ParseResult } from './catalog.ts'
import { DEFAULT_LESSON_SOURCE, REFERENCE_LICENSE, REFERENCE_SOURCE_NAME, referenceUrl } from './sources.ts'
import { LEVELS, type StaticLesson, type TimedSentence, type VocabItem } from './types.ts'

export interface PublishInput {
  title: string
  langId: string
  createdAt: number
  duration: number
  sentences: TimedSentence[]
  level: string
  /** Name of the chosen audio file; the lesson id and audioUrl are derived from it. */
  fileName: string
  /** Lessons of the loaded catalog, used to pick the order (may be empty). */
  existing: StaticLesson[]
  /** Link of the original (video, article...). Empty = the default VOA source; otherwise a reference source. */
  sourceUrl?: string
  /** Folder of the lesson (Menu tab). Empty = the folder of its level (A1, A2). */
  folder?: string
  /** Vocabulary of the lesson (empty = none). */
  vocab?: VocabItem[]
}

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error })

/** "lessons/voa/L01 Welcome.mp3" -> "l01-welcome". */
export function slugFromPath(path: string): string {
  const file = path.split(/[/\\]/).pop() ?? ''
  return file
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** The id as typed in a text field: same characters as {@link slugFromPath} but dashes may trail while typing. */
export const typingSlug = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')

/** Where the exported lesson's audio goes, relative to public/. */
export const audioUrlFor = (id: string) => `lessons/voa/${id}.mp3`

/**
 * Order of an exported lesson: the order of the catalog lesson with the same id if it has one,
 * otherwise (highest order among lessons of the same level) + 1, or 1 when none.
 */
export function nextOrder(existing: StaticLesson[], id: string, level: string): number {
  const same = existing.find((l) => l.id === id)
  if (same?.order !== undefined) return same.order
  const orders = existing.filter((l) => l.level === level).map((l) => l.order ?? 0)
  return Math.max(0, ...orders) + 1
}

/** Validate the export form and return a StaticLesson, or a Vietnamese error message. */
export function buildStaticLesson(input: PublishInput): ParseResult<StaticLesson> {
  const id = slugFromPath(input.fileName)
  if (!id) return fail('Không tạo được mã bài (id) từ tên file. Hãy đổi tên file audio (dùng chữ và số) rồi tải lại.')

  const title = input.title.trim()
  if (!title) return fail('Hãy nhập tên bài.')

  const level = LEVELS.find((l) => l === input.level)
  if (!level) return fail(`Hãy chọn trình độ (${LEVELS.join(' hoặc ')}).`)

  const folderText = (input.folder ?? '').trim()
  const folder = folderText ? cleanFolderName(folderText) : null
  if (folderText && !folder) return fail('Tên thư mục phải từ 1 đến 30 ký tự.')

  const link = (input.sourceUrl ?? '').trim()
  const ref = link ? referenceUrl(link) : null
  if (link && !ref) return fail('Nguồn tham khảo phải là một đường dẫn http:// hoặc https://.')

  const result = parseStaticLesson({
    id,
    kind: 'static',
    title,
    langId: input.langId,
    createdAt: input.createdAt,
    audioUrl: audioUrlFor(id),
    duration: input.duration,
    sentences: input.sentences,
    level,
    source: ref ? { name: REFERENCE_SOURCE_NAME, url: ref, license: REFERENCE_LICENSE } : DEFAULT_LESSON_SOURCE,
    order: nextOrder(input.existing, id, level),
    ...(folder && { folder }),
    ...(input.vocab && input.vocab.length > 0 && { vocab: input.vocab }),
  })
  return result.ok ? result : fail(`Dữ liệu chưa hợp lệ: ${result.error}`)
}

/** Download JSON through a temporary <a download> link. The audio file is never included. */
export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.append(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
