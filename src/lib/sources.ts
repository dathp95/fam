/**
 * Ways to get a lesson, shown as "Chọn nguồn bài" on Home.
 * To add a source: add an entry here and handle its id in Home's `pickSource` switch.
 */

export type LessonSourceId = 'catalog' | 'upload' | 'auto' | 'link'

export interface LessonSourceOption {
  id: LessonSourceId
  label: string
  description: string
  /** false = shown dimmed with "Sắp có". */
  available: boolean
}

export const LESSON_SOURCES: LessonSourceOption[] = [
  {
    id: 'catalog',
    label: 'Bài có sẵn',
    description: 'Bài nghe từ Voice of America (public domain).',
    available: true,
  },
  {
    id: 'upload',
    label: 'Tải file của bạn',
    description: 'Audio hoặc video ngắn, kèm transcript bạn dán vào.',
    available: true,
  },
  {
    id: 'auto',
    label: 'Nhận dạng tự động',
    description: 'Tự chép lời từ file bằng Whisper, không cần dán chữ.',
    available: false,
  },
  {
    id: 'link',
    label: 'Dán đường dẫn',
    description: 'Tạo bài từ link audio hoặc video.',
    available: false,
  },
]

/** Source written into every lesson exported from the admin Review screen (edit here to change it). */
export const DEFAULT_LESSON_SOURCE = {
  name: 'Voice of America',
  url: 'https://learningenglish.voanews.com/',
  license: 'public domain',
} as const

/** Source of a lesson that is not from VOA: the admin pastes the link of the original (reference only). */
export const REFERENCE_SOURCE_NAME = 'Nguồn tham khảo'
export const REFERENCE_LICENSE = 'Chỉ để tham khảo, không phải public domain'

/** A valid http(s) link (trimmed), or null. */
export function referenceUrl(value: string): string | null {
  const v = value.trim()
  try {
    const u = new URL(v)
    return u.protocol === 'http:' || u.protocol === 'https:' ? v : null
  } catch {
    return null
  }
}

/** Source of a lesson whose reference is plain text (not a link): the text is kept in `url`. */
export const REFERENCE_NOTE_NAME = 'Ghi chú nguồn'
/** Longest reference text. */
export const MAX_REFERENCE_NOTE = 500

/** What the admin typed in the reference field: a link (http/https/www.) or a text. */
const looksLikeLink = (v: string): boolean => /^(https?:\/\/|www\.)/i.test(v)

export type Reference = { kind: 'link'; value: string } | { kind: 'note'; value: string }

/**
 * Turn the reference field into what the learner sees: a link to open or a text to read.
 * Empty gives `{ ok: true, value: null }` (the default source). Something that starts like a link must be
 * a valid http(s) link; anything else is a text of at most MAX_REFERENCE_NOTE characters.
 */
export function parseReference(input: string): { ok: true; value: Reference | null } | { ok: false; error: string } {
  const v = input.trim()
  if (!v) return { ok: true, value: null }
  if (looksLikeLink(v)) {
    const url = referenceUrl(v)
    return url ? { ok: true, value: { kind: 'link', value: url } } : { ok: false, error: 'Nguồn tham khảo phải là một đường dẫn http:// hoặc https://.' }
  }
  if (v.length > MAX_REFERENCE_NOTE) return { ok: false, error: `Ghi chú nguồn tối đa ${MAX_REFERENCE_NOTE} ký tự.` }
  return { ok: true, value: { kind: 'note', value: v } }
}

/** The `source` to store for a reference. */
export const sourceOfReference = (ref: Reference) => ({
  name: ref.kind === 'link' ? REFERENCE_SOURCE_NAME : REFERENCE_NOTE_NAME,
  url: ref.value,
  license: REFERENCE_LICENSE,
})

/** The reference of a lesson's source (what the card shows), or null for a plain source like VOA. */
export function referenceOf(source: { name: string; url: string }): Reference | null {
  const v = source.url.trim()
  if (!v) return null
  if (source.name === REFERENCE_SOURCE_NAME) return referenceUrl(v) ? { kind: 'link', value: v } : null
  if (source.name === REFERENCE_NOTE_NAME) return { kind: 'note', value: v }
  return null
}

/** The text to show in the reference field for a lesson's source ('' for the default VOA source). */
export const referenceLinkOf = (source: { name: string; url: string }): string => referenceOf(source)?.value ?? ''
