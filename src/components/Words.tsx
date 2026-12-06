import { useEffect, useMemo, useState } from 'react'
import { useLang } from '../hooks/useLang.ts'
import { speak, stopSpeaking, ttsSupported } from '../lib/tts.ts'
import { collectVocab, filterVocab } from '../lib/vocabIndex.ts'
import type { StaticLesson } from '../lib/types.ts'
import { FavoriteIcon, InfoIcon, SearchIcon, SpeakerIcon, XIcon } from './icons.tsx'

const PAGE = 50

/** The Từ vựng tab: the words of every open lesson in one list, with a filter and the device voice reading a word aloud. */
export function Words({ lessons, onOpenLesson, starred, onStar }: { lessons: StaticLesson[]; onOpenLesson: (lesson: StaticLesson) => void; starred: readonly string[]; onStar: (word: string) => void }) {
  const { m } = useLang()
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [speaking, setSpeaking] = useState<string | null>(null)
  /** Only the magnifier shows until it is tapped; then the search box opens beside it. */
  const [searchOpen, setSearchOpen] = useState(false)
  /** Only the starred words. */
  const [starOnly, setStarOnly] = useState(false)
  /** Words whose lessons are shown (the (i) button of the card). */
  const [infoOpen, setInfoOpen] = useState<ReadonlySet<string>>(new Set())
  const entries = useMemo(() => collectVocab(lessons), [lessons])
  const starSet = useMemo(() => new Set(starred), [starred])
  const found = useMemo(() => filterVocab(entries, query).filter((e) => !starOnly || starSet.has(e.word.toLowerCase())), [entries, query, starOnly, starSet])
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
      <div className="words-search">
        <button
          className="btn chip icon-chip"
          aria-pressed={starOnly}
          aria-label={starOnly ? m.words.starOnAria : m.words.starOffAria}
          title={starOnly ? m.tools.showAll : m.words.starOffAria}
          onClick={() => {
            setStarOnly(!starOnly)
            setLimit(PAGE)
          }}
        >
          <FavoriteIcon filled={starOnly} />
        </button>
        <button
          className="btn chip icon-chip"
          aria-pressed={searchOpen}
          aria-expanded={searchOpen}
          aria-label={searchOpen ? m.tools.searchClose : m.tools.searchOpen}
          title={searchOpen ? m.tools.searchCloseTitle : m.tools.searchOpen}
          onClick={() => {
            setSearchOpen(!searchOpen)
            setQuery('')
            setLimit(PAGE)
          }}
        >
          <SearchIcon />
        </button>
        {searchOpen && (
          <div className="searchbox">
            <SearchIcon size={18} />
            <input
              type="search"
              autoFocus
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
        )}
      </div>
      <p className="muted words-count" role="status">
        {entries.length === 0 ? m.words.empty : found.length === 0 ? (starOnly && query === '' ? m.words.noStars : m.words.none) : m.words.count(found.length)}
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
              <button
                className={`fav-mini words-info${canSpeak ? '' : ' alone'}`}
                aria-expanded={infoOpen.has(e.word)}
                aria-label={m.words.info(e.word)}
                title={m.words.info(e.word)}
                onClick={() =>
                  setInfoOpen((set) => {
                    const next = new Set(set)
                    if (!next.delete(e.word)) next.add(e.word)
                    return next
                  })
                }
              >
                <InfoIcon size={18} />
              </button>
              <button
                className="fav-mini words-star"
                aria-pressed={starSet.has(e.word.toLowerCase())}
                aria-label={m.words.star(starSet.has(e.word.toLowerCase()), e.word)}
                title={m.words.star(starSet.has(e.word.toLowerCase()), e.word)}
                onClick={() => onStar(e.word)}
              >
                <FavoriteIcon size={18} filled={starSet.has(e.word.toLowerCase())} />
              </button>
            </div>
            <p className="words-meaning">{e.meanings.join(' · ')}</p>
            {e.examples.map((x, k) => (
              <p key={k} className="muted words-example">
                {x}
              </p>
            ))}
            {infoOpen.has(e.word) && (
            <p className="words-lessons">
              {e.lessons.map((l) => {
                const lesson = lessons.find((x) => x.id === l.id)
                return lesson ? (
                  <button key={l.id} className="btn link" onClick={() => onOpenLesson(lesson)}>
                    {l.title}
                  </button>
                ) : null
              })}
            </p>
            )}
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
