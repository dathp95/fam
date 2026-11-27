import { useEffect, useRef } from 'react'
import { formatDuration } from '../lib/listen.ts'
import type { Lesson, PlaybackSource } from '../lib/types.ts'

interface Props {
  lesson: Lesson
  source: PlaybackSource
  /** The audio played to the end: counts as one listen. */
  onFinished: () => void
  onBack: () => void
}

/**
 * Basic listening screen (Milestone 1): the whole lesson through the browser's own audio controls
 * and the sentence list. Milestone 2 replaces it with the full player.
 */
export function Listen({ lesson, source, onFinished, onBack }: Props) {
  const audioRef = useRef<HTMLAudioElement>(null)

  // The source is attached imperatively so a Blob's object URL is created and revoked with the screen.
  useEffect(() => {
    const el = audioRef.current
    if (!el || source === null) return
    const isBlob = typeof source !== 'string'
    const url = isBlob ? URL.createObjectURL(source) : source
    el.src = url
    return () => {
      el.pause()
      el.removeAttribute('src')
      el.load()
      if (isBlob) URL.revokeObjectURL(url)
    }
  }, [source])

  return (
    <div className="stack">
      <button className="btn" onClick={onBack}>
        ← Về danh sách
      </button>
      <h2>{lesson.title}</h2>
      <span className="muted">
        {lesson.sentences.length} câu · {formatDuration(lesson.kind === 'tts' ? 0 : lesson.duration)}
      </span>
      <audio ref={audioRef} controls preload="auto" onEnded={onFinished} style={{ width: '100%' }} />
      <ol className="listen-sentences">
        {lesson.sentences.map((s) => (
          <li key={s.id}>
            {s.text}
            {s.vi && <div className="vi">{s.vi}</div>}
          </li>
        ))}
      </ol>
    </div>
  )
}
