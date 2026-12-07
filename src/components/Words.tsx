import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { useKept } from '../hooks/useKept.ts'
import { useLang } from '../hooks/useLang.ts'
import { speak, stopSpeaking, ttsSupported } from '../lib/tts.ts'
import { collectVocab, filterVocab, type WordEntry } from '../lib/vocabIndex.ts'
import type { StaticLesson } from '../lib/types.ts'
import { FavoriteIcon, InfoIcon, SearchIcon, SpeakerIcon, XIcon } from './icons.tsx'

const PAGE = 30

/** The Từ vựng tab: the words of every open lesson in one list, with a filter and the device voice reading a word aloud. */
export function Words({ lessons, onOpenLesson, starred, onStar }: { lessons: StaticLesson[]; onOpenLesson: (lesson: StaticLesson) => void; starred: readonly string[]; onStar: (word: string) => void }) {
  const { m } = useLang()
  // The search, filter and open (i) cards are kept: Back from a lesson opened here finds the list as it was left.
  const [query, setQuery] = useKept('words.query', '')
  const [limit, setLimit] = useKept('words.limit', PAGE)
  const [speaking, setSpeaking] = useState<string | null>(null)
  /** Only the magnifier shows until it is tapped; then the search box opens beside it. */
  const [searchOpen, setSearchOpen] = useKept('words.searchOpen', false)
  /** Only the starred words. */
  const [starOnly, setStarOnly] = useKept('words.starOnly', false)
  /** Words whose lessons are shown (the (i) button of the card). */
  const [infoOpen, setInfoOpen] = useKept<ReadonlySet<string>>('words.infoOpen', new Set())
  const entries = useMemo(() => collectVocab(lessons), [lessons])
  const starSet = useMemo(() => new Set(starred), [starred])
  // The box answers at once; the list follows when the phone has a moment (a letter may change all the cards).
  const deferredQuery = useDeferredValue(query)
  const found = useMemo(() => filterVocab(entries, deferredQuery).filter((e) => !starOnly || starSet.has(e.word.toLowerCase())), [entries, deferredQuery, starOnly, starSet])
  const canSpeak = ttsSupported()

  useEffect(() => stopSpeaking, [])

  // Stable handlers: a card is drawn again only when its own star, (i) or speaker changes, so a tap does not redraw the whole list.
  const latest = useRef({ speaking, onStar, onOpenLesson, lessons })
  useEffect(() => {
    latest.current = { speaking, onStar, onOpenLesson, lessons }
  })
  const say = useCallback((word: string) => {
    if (latest.current.speaking === word) {
      stopSpeaking()
      setSpeaking(null)
      return
    }
    setSpeaking(word)
    if (!speak(word, 'en-US', 1, () => setSpeaking((now) => (now === word ? null : now)))) setSpeaking(null)
  }, [])
  const toggleInfo = useCallback((word: string) => {
    setInfoOpen((set) => {
      const next = new Set(set)
      if (!next.delete(word)) next.add(word)
      return next
    })
  }, [setInfoOpen])
  const star = useCallback((word: string) => latest.current.onStar(word), [])
  const openById = useCallback((id: string) => {
    const lesson = latest.current.lessons.find((x) => x.id === id)
    if (lesson) latest.current.onOpenLesson(lesson)
  }, [])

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
      {(entries.length === 0 || found.length === 0) && (
        <p className="muted words-count" role="status">
          {entries.length === 0 ? m.words.empty : starOnly && query === '' ? m.words.noStars : m.words.none}
        </p>
      )}
      <ul className="words-list">
        {found.slice(0, limit).map((e) => (
          <WordCard
            key={e.word.toLowerCase()}
            entry={e}
            starred={starSet.has(e.word.toLowerCase())}
            speaking={speaking === e.word}
            infoOpen={infoOpen.has(e.word)}
            canSpeak={canSpeak}
            onSay={say}
            onInfo={toggleInfo}
            onStar={star}
            onOpenLesson={openById}
          />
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

interface CardProps {
  entry: WordEntry
  starred: boolean
  speaking: boolean
  infoOpen: boolean
  canSpeak: boolean
  onSay: (word: string) => void
  onInfo: (word: string) => void
  onStar: (word: string) => void
  onOpenLesson: (id: string) => void
}

/** One word of the list. Memoised: only the card whose star, (i) or speaker changed is drawn again. */
const WordCard = memo(function WordCard({ entry: e, starred, speaking, infoOpen, canSpeak, onSay, onInfo, onStar, onOpenLesson }: CardProps) {
  const { m } = useLang()
  return (
    <li className="card words-item">
      <div className="words-head">
        <b className="words-word">{e.word}</b>
        {e.ipa && <span className="muted words-ipa">{e.ipa}</span>}
        {canSpeak && (
          <button className="fav-mini words-say" aria-pressed={speaking} aria-label={m.words.say(e.word)} title={m.words.say(e.word)} onClick={() => onSay(e.word)}>
            <SpeakerIcon size={18} />
          </button>
        )}
        <button
          className={`fav-mini words-info${canSpeak ? '' : ' alone'}`}
          aria-expanded={infoOpen}
          aria-label={m.words.info(e.word)}
          title={m.words.info(e.word)}
          onClick={() => onInfo(e.word)}
        >
          <InfoIcon size={18} />
        </button>
        <button
          className="fav-mini words-star"
          aria-pressed={starred}
          aria-label={m.words.star(starred, e.word)}
          title={m.words.star(starred, e.word)}
          onClick={() => onStar(e.word)}
        >
          <FavoriteIcon size={18} filled={starred} />
        </button>
      </div>
      <p className="words-meaning">{e.meanings.join(' · ')}</p>
      {e.examples.map((x, k) => (
        <p key={k} className="muted words-example">
          {x}
        </p>
      ))}
      {infoOpen && (
        <p className="words-lessons">
          {e.lessons.map((l) => (
            <button key={l.id} className="btn link" onClick={() => onOpenLesson(l.id)}>
              {l.title}
            </button>
          ))}
        </p>
      )}
    </li>
  )
})
