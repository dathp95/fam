/** Shared domain types. */

export interface Sentence {
  id: string
  text: string
  /** Chinese lessons (langId "zh"): `text` is the Hanzi and this is its Pinyin; absent for other lessons. */
  pinyin?: string
  /** Optional translated subtitles: language code -> text (see subtitles.ts). */
  subs?: Record<string, string>
}

/** A sentence that maps to a time range inside an uploaded media file (seconds). */
export interface TimedSentence extends Sentence {
  start: number
  end: number
}

interface LessonBase {
  id: string
  title: string
  /** Key into LANGUAGES (see languages.ts). */
  langId: string
  createdAt: number
}

/** Built-in lesson read aloud by speechSynthesis. */
export interface SampleLesson extends LessonBase {
  kind: 'tts'
  sentences: Sentence[]
}

/** User lesson backed by an audio/video Blob stored separately in IndexedDB. */
export interface MediaLesson extends LessonBase {
  kind: 'media'
  duration: number
  sentences: TimedSentence[]
  /** Name of the file it was made from; the admin publish derives the catalog id from it. */
  fileName?: string
  /** Vocabulary typed in the admin review screen (kept so saving does not lose it). */
  vocab?: VocabItem[]
}

export type Level = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'
export const LEVELS: readonly Level[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']

export interface SourceInfo {
  name: string
  url: string
  license: string
}

/** Lesson shipped with the app (public/lessons/index.json); audio is fetched by URL. */
export interface StaticLesson extends LessonBase {
  kind: 'static'
  /** Path relative to BASE_URL, e.g. "lessons/voa/l01.mp3". */
  audioUrl: string
  duration: number
  sentences: TimedSentence[]
  level: Level
  source: SourceInfo
  /** Position inside the same level (starts at 1). */
  order?: number
  /** Folder the admin put the lesson in (Menu tab); without it the folder is the level. */
  folder?: string
  /** Vocabulary to look through before listening (admin writes it in the Review screen). */
  vocab?: VocabItem[]
}

/** One word to look at before listening: the English word, its Vietnamese meaning, and optionally its pronunciation and an example. */
export interface VocabItem {
  word: string
  meaning: string
  /** Pronunciation, e.g. "/ruː'tiːn/". */
  ipa?: string
  /** An example sentence. */
  example?: string
  /** Marked with "*" when the lesson was loaded: the word is starred for the learner the first time it is seen. */
  star?: boolean
}

export type Lesson = SampleLesson | MediaLesson | StaticLesson

/** Where practice audio comes from: a stored file, a URL, or nothing (TTS). */
export type PlaybackSource = Blob | string | null

/** A lesson being created/edited in the review screen, before it is saved. */
export interface Draft {
  id: string
  title: string
  langId: string
  createdAt: number
  media: Blob
  duration: number
  sentences: TimedSentence[]
  /** How the timings were obtained (shown as a hint in the review screen). */
  timing: 'snapped' | 'estimated' | 'saved'
  /** Name of the uploaded file, when known (the admin export derives the lesson id from it). */
  fileName?: string
  /** Level of the catalog lesson being edited (admin); preselects the "Trình độ" select. */
  level?: string
  /** Link of the reference source of the catalog lesson being edited (admin); prefills the source field. */
  sourceUrl?: string
  /** Folder of the catalog lesson being edited (admin); prefills the folder field. */
  folder?: string
  /** Vocabulary of the catalog lesson being edited (admin); prefills the vocabulary field. */
  vocab?: VocabItem[]
}
