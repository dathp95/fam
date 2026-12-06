import { useEffect, useMemo, useState } from 'react'
import { useLang } from '../hooks/useLang.ts'
import { speak, stopSpeaking, ttsSupported } from '../lib/tts.ts'
import { collectVocab, filterVocab } from '../lib/vocabIndex.ts'
import type { StaticLesson } from '../lib/types.ts'
import { SearchIcon, SpeakerIcon, XIcon } from './icons.tsx'

const PAGE = 50

/** The Từ vựng tab: the words of every open lesson in one list, with a filter and the device voice reading a word aloud. */
export function Words({ lessons, onOpenLesson }: { lessons: StaticLesson[]; onOpenLesson: (lesson: StaticLesson) => void }) {
  const { m } = useLang()
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [speaking, setSpeaking] = useState<string | null>(null)
  const entries = useMemo(() => collectVocab(lessons), [lessons])
  const found = useMemo(() => filterVocab(entries, query), [entries, query])
  const canSpeak = ttsSupported()

  useEffect(() => stopSpeaking, [])

  const say = (word: string) => {
    if (speaking === word) {
      stopSpeaking()
      setSpeaking(null)
      return
    }
    setSpeaking(word)
    if (!speak(word, 'en-US', 1, () => setSpeaking((now) => (now === word ? null : now)))) setSpeaking(null)
  }

  return (
    <div className="stack words">
      <div className="searchbox">
        <SearchIcon size={18} />
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setLimit(PAGE)
          }}
          aria-label={m.words.searchLabel}
          placeholder={m.words.searchPlaceholder}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
        />
        {query !== '' && (
          <button type="button" className="fav-mini" aria-label={m.tools.searchClear} title={m.tools.searchClear} onClick={() => setQuery('')}>
            <XIcon size={16} />
          </button>
        )}
      </div>
      <p className="muted words-count" role="status">
        {entries.length === 0 ? m.words.empty : found.length === 0 ? m.words.none : m.words.count(found.length)}
      </p>
      <ul className="words-list">
        {found.slice(0, limit).map((e) => (
          <li key={e.word.toLowerCase()} className="card words-item">
            <div className="words-head">
              <b className="words-word">{e.word}</b>
              {e.ipa && <span className="muted words-ipa">{e.ipa}</span>}
              {canSpeak && (
                <button
                  className="fav-mini words-say"
                  aria-pressed={speaking === e.word}
                  aria-label={m.words.say(e.word)}
                  title={m.words.say(e.word)}
                  onClick={() => say(e.word)}
                >
                  <SpeakerIcon size={18} />
                </button>
              )}
            </div>
            <p className="words-meaning">{e.meanings.join(' · ')}</p>
            {e.examples.map((x, k) => (
              <p key={k} className="muted words-example">
                {x}
              </p>
            ))}
            <p className="words-lessons">
              {e.lessons.slice(0, 3).map((l) => {
                const lesson = lessons.find((x) => x.id === l.id)
                return lesson ? (
                  <button key={l.id} className="btn link" onClick={() => onOpenLesson(lesson)}>
                    {l.title}
                  </button>
                ) : null
              })}
              {e.lessons.length > 3 && <span className="muted">{m.words.moreLessons(e.lessons.length - 3)}</span>}
            </p>
          </li>
        ))}
      </ul>
      {found.length > limit && (
        <button className="btn" onClick={() => setLimit((n) => n + PAGE)}>
          {m.words.more(Math.min(PAGE, found.length - limit))}
        </button>
      )}
    </div>
  )
}
