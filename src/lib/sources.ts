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

/** The link to show in the "Nguồn tham khảo" field for a lesson's source ('' for the default VOA source). */
export const referenceLinkOf = (source: { name: string; url: string }): string =>
  source.name === REFERENCE_SOURCE_NAME ? source.url : ''
