import { useEffect, useRef, useState } from 'react'
import type { LoadedCatalog } from '../lib/catalog.ts'
import { currentLesson, defaultTab, orderedLessons, recentLessons, stepTab, tabsFor, type HomeTab } from '../lib/homeTabs.ts'
import { groupStaticLessons, levelCounts, levelLabel } from '../lib/lessonGroups.ts'
import { formatDuration } from '../lib/listen.ts'
import { bonusLessonId, buildBonusLesson } from '../lib/pictures.ts'
import { PASS_SCORE, type LessonDone, type ListenInfo, type Progress } from '../lib/progress.ts'
import { LESSON_SOURCES, type LessonSourceId } from '../lib/sources.ts'
import type { Level, Lesson, MediaLesson, Picture, StaticLesson } from '../lib/types.ts'
import { Album } from './Album.tsx'
import { CheckAllIcon, CheckIcon, HeadphonesIcon, HistoryIcon, ListChecksIcon, MenuIcon, PausedIcon, PlayIcon } from './icons.tsx'
import { PictureCard } from './PictureCard.tsx'

interface Props {
  progress: Progress
  /** Dictation enabled (DICTATION_ENABLED): the old three tabs. Otherwise the listening list. */
  dictation: boolean
  /** Lessons the user created from their own files. */
  userLessons: MediaLesson[]
  /** Show "Chọn nguồn bài" and the (possibly empty) "Bài của bạn" section. Off for regular learners. */
  showSources: boolean
  /** null while the catalog is still loading. */
  catalog: LoadedCatalog | null
  loading: boolean
  message: string
  /** Dictation: practise a lesson. */
  onStart: (lesson: Lesson) => void
  /** Listening: open the player for a lesson. */
  onListen: (lesson: StaticLesson | MediaLesson) => void
  /** Listening: play several lessons one after another (the learner's selection, in list order). */
  onListenMany: (lessons: (StaticLesson | MediaLesson)[]) => void
  onEdit: (lesson: MediaLesson) => void
  /** Admin only (dev + ?admin): edit a catalog lesson. Absent for learners. */
  onEditStatic?: (lesson: StaticLesson) => void
  /** Admin only (dev + ?admin): remove a catalog lesson. Absent for learners. */
  onDeleteStatic?: (lesson: StaticLesson) => void
  onDelete: (lesson: MediaLesson) => void
  onNew: () => void
  /** Completed pictures (the album), oldest first. */
  album: Picture[]
  tab: HomeTab
  onTab: (tab: HomeTab) => void
}

const CATALOG_SECTION_ID = 'catalog-section'

export function Home({
  progress,
  dictation,
  userLessons,
  showSources,
  catalog,
  loading,
  message,
  onStart,
  onListen,
  onListenMany,
  onEdit,
  onEditStatic,
  onDeleteStatic,
  onDelete,
  onNew,
  album,
  tab: requestedTab,
  onTab,
}: Props) {
  const tabs = tabsFor(dictation)
  // Listening: show only the lessons of one level (null = all), picked from the menu next to the tabs.
  const [levelFilter, setLevelFilter] = useState<Level | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  // Listening: pick several lessons to play as a list.
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const toggleSelected = (id: string) =>
    setSelected((set) => {
      const next = new Set(set)
      if (!next.delete(id)) next.add(id)
      return next
    })
  // A tab that does not exist in this mode (e.g. after the flag changed) falls back to the first one.
  const tab = tabs.some((t) => t.id === requestedTab) ? requestedTab : defaultTab(dictation)

  function pickSource(id: LessonSourceId) {
    switch (id) {
      case 'catalog':
        document.getElementById(CATALOG_SECTION_ID)?.scrollIntoView({ block: 'start' })
        break
      case 'upload':
        onNew()
        break
      case 'auto':
      case 'link':
        break // not available yet
    }
  }

  // Level -> lessons by `order`; a single level has no heading.
  const allLevels = catalog ? groupStaticLessons(catalog.lessons) : []
  const counts = catalog ? levelCounts(catalog.lessons) : []
  // A filter whose level has no lessons any more (catalog changed) shows everything.
  const activeFilter = !dictation && levelFilter !== null && allLevels.some((g) => g.level === levelFilter) ? levelFilter : null
  const levels = activeFilter ? allLevels.filter((g) => g.level === activeFilter) : allLevels
  const isDone = (id: string) => Object.hasOwn(progress.lessonsDone, id)
  const listenInfo = (id: string) => (Object.hasOwn(progress.listens, id) ? progress.listens[id] : undefined)
  const rowFor = (l: StaticLesson) =>
    dictation ? (
      <StaticLessonCard
        key={l.id}
        lesson={l}
        done={isDone(l.id) ? progress.lessonsDone[l.id] : undefined}
        attempts={Object.hasOwn(progress.history, l.id) ? progress.history[l.id] : undefined}
        onStart={() => onStart(l)}
        onEdit={onEditStatic && (() => onEditStatic(l))}
        onDelete={onDeleteStatic && (() => onDeleteStatic(l))}
      />
    ) : (
      <ListenCard
        key={l.id}
        lesson={l}
        info={listenInfo(l.id)}
        selecting={selecting}
        selected={selected.has(l.id)}
        onToggle={() => toggleSelected(l.id)}
        onListen={() => onListen(l)}
        onEdit={onEditStatic && (() => onEditStatic(l))}
        onDelete={onDeleteStatic && (() => onDeleteStatic(l))}
      />
    )
  // The lesson to continue, and the picture being uncovered (missing while the catalog loads).
  const current = catalog ? currentLesson(catalog.lessons, isDone) : undefined
  const activePicture = progress.picture ? catalog?.pictures.find((p) => p.id === progress.picture?.id) : undefined

  // Lessons the user already saved stay reachable even when the picker is hidden.
  const showMine = showSources || userLessons.length > 0

  const sourcesSection = showSources && (
    <section className="stack" aria-labelledby="sources-title">
      <h2 id="sources-title">Chọn nguồn bài</h2>
      <div className="sources">
        {LESSON_SOURCES.map((s) => (
          <button key={s.id} className="card source" disabled={!s.available} onClick={() => pickSource(s.id)}>
            <span className="source-label">
              {s.label}
              {!s.available && <span className="tag">Sắp có</span>}
            </span>
            <span className="muted">{s.description}</span>
          </button>
        ))}
      </div>
    </section>
  )

  const catalogList = (
    <div className="stack" id={CATALOG_SECTION_ID}>
      {catalog === null && <p className="status">Đang tải bài có sẵn…</p>}
      {catalog?.error && <p className="muted">{catalog.error}</p>}
      {catalog && !catalog.error && levels.length === 0 && <p className="muted">Chưa có bài có sẵn.</p>}
      {levels.map((g) => (
        <div className="stack" key={g.level}>
          {(levels.length > 1 || activeFilter) && <h3 className="group-title">{g.level}</h3>}
          {g.lessons.map(rowFor)}
        </div>
      ))}
    </div>
  )

  const mineSection = showMine && (
    <section className="stack" aria-labelledby="mine-title">
      <h2 id="mine-title">Bài của bạn</h2>
      {loading && <p className="status">Đang tải bài học đã lưu…</p>}
      {!loading && userLessons.length === 0 && (
        <p className="muted">Chưa có bài nào. Chọn "Tải file của bạn" ở trên để tạo bài.</p>
      )}
      {userLessons.map((l) =>
        dictation ? (
          <div className="card lesson" key={l.id}>
            <div>
              <h3>{l.title}</h3>
              <span className="muted">{l.sentences.length} câu </span>
              <span className="tag">File của bạn</span>
            </div>
            <div className="row">
              <button className="btn" onClick={() => onEdit(l)}>
                Chỉnh sửa
              </button>
              <button className="btn" onClick={() => onDelete(l)}>
                Xóa
              </button>
              <button className="btn primary" onClick={() => onStart(l)}>
                Luyện tập
              </button>
            </div>
          </div>
        ) : (
          <ListenCard
            key={l.id}
            lesson={l}
            info={listenInfo(l.id)}
            mine
            selecting={selecting}
            selected={selected.has(l.id)}
            onToggle={() => toggleSelected(l.id)}
            onListen={() => onListen(l)}
            onEdit={() => onEdit(l)}
            onDelete={() => onDelete(l)}
          />
        ),
      )}
    </section>
  )

  // Every lesson that can be listened to, in the order the lists show them.
  const listenable: (StaticLesson | MediaLesson)[] = [...orderedLessons(catalog?.lessons ?? []), ...userLessons]
  const chosen = listenable.filter((l) => selected.has(l.id))
  const allChosen = listenable.length > 0 && chosen.length === listenable.length

  const selectionBar = !dictation && selecting && (
    <div className="select-bar" role="group" aria-label="Chọn bài để nghe liền">
      <span>{chosen.length}/{listenable.length}</span>
      <button
        className="btn icon"
        aria-label={allChosen ? 'Bỏ chọn hết' : 'Chọn tất cả'}
        title={allChosen ? 'Bỏ chọn hết' : 'Chọn tất cả'}
        aria-pressed={allChosen}
        onClick={() => setSelected(allChosen ? new Set() : new Set(listenable.map((l) => l.id)))}
      >
        <CheckAllIcon />
      </button>
      <button
        className="btn primary icon"
        disabled={chosen.length === 0}
        aria-label={`Nghe danh sách (${chosen.length} bài)`}
        title="Nghe danh sách"
        onClick={() => onListenMany(chosen)}
      >
        <HeadphonesIcon />
        {chosen.length > 0 && <span className="count">{chosen.length}</span>}
      </button>
    </div>
  )

  const recent = recentLessons<StaticLesson | MediaLesson>([...(catalog?.lessons ?? []), ...userLessons], progress.listens)

  return (
    <div className="stack">
      <div className="tabs-bar">
        {!dictation && counts.length > 0 && (
          <div className="level-menu-wrap">
            <button
              className="level-menu-btn"
              data-menu="level"
              aria-haspopup="listbox"
              aria-expanded={menuOpen}
              aria-label="Chọn trình độ"
              title="Chọn trình độ"
              onClick={() => setMenuOpen((o) => !o)}
            >
              <MenuIcon />
            </button>
            {menuOpen && (
              <LevelMenu
                counts={counts}
                total={catalog?.lessons.length ?? 0}
                value={activeFilter}
                onPick={(level) => {
                  setLevelFilter(level)
                  setMenuOpen(false)
                  onTab('listen')
                }}
                onClose={() => setMenuOpen(false)}
              />
            )}
          </div>
        )}
      <div
        className="tabs"
        role="tablist"
        aria-label="Màn hình chính"
        onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
          e.preventDefault()
          const next = stepTab(tab, e.key === 'ArrowRight' ? 1 : -1, tabs)
          onTab(next)
          document.getElementById(`tab-${next}`)?.focus()
        }}
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            role="tab"
            aria-selected={tab === t.id}
            aria-controls="home-panel"
            tabIndex={tab === t.id ? 0 : -1}
            aria-label={t.label}
            title={t.label}
            onClick={() => onTab(t.id)}
          >
            {dictation ? t.label : <TabIcon id={t.id} />}
          </button>
        ))}
      </div>
      </div>

      <div className="stack" id="home-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'learning' && (
          <>
            {catalog === null && <p className="status">Đang tải…</p>}
            {catalog?.error && <p className="muted">{catalog.error}</p>}
            {catalog && !catalog.error && !current && <p className="muted">Chưa có bài có sẵn.</p>}
            {current && rowFor(current)}
            {activePicture && progress.picture && (
              <PictureCard
                picture={activePicture}
                state={progress.picture}
                bonusDone={isDone(bonusLessonId(activePicture.id))}
                onStartBonus={() => onStart(buildBonusLesson(activePicture))}
              />
            )}
          </>
        )}

        {(tab === 'lessons' || tab === 'listen') && (
          <>
            {tab === 'listen' && listenable.length > 1 && (
              <div className="row">
                <button
                  className="btn chip icon-chip"
                  aria-pressed={selecting}
                  aria-label={selecting ? 'Xong, thoát chế độ chọn bài' : 'Chọn nhiều bài để nghe liền'}
                  title={selecting ? 'Xong' : 'Chọn nhiều bài để nghe liền'}
                  onClick={() => {
                    setSelecting(!selecting)
                    setSelected(new Set())
                  }}
                >
                  {selecting ? <CheckIcon /> : <ListChecksIcon />}
                </button>
              </div>
            )}
            {sourcesSection}
            {catalogList}
            {mineSection}
          </>
        )}

        {tab === 'recent' && (
          <>
            {recent.length === 0 && <p className="muted">Bạn chưa nghe bài nào. Chọn một bài ở tab "Nghe" để bắt đầu.</p>}
            {recent.map((l) => (
              <ListenCard
                key={l.id}
                lesson={l}
                info={listenInfo(l.id)}
                mine={l.kind === 'media'}
                onListen={() => onListen(l)}
              />
            ))}
          </>
        )}

        {tab === 'album' && (
          <Album
            pictures={album}
            total={catalog?.pictures.length ?? 0}
            bonusDone={(id) => isDone(bonusLessonId(id))}
            onStartBonus={(picture) => onStart(buildBonusLesson(picture))}
          />
        )}
      </div>

      {message && (
        <p className="err" role="alert">
          {message}
        </p>
      )}

      {selectionBar}
    </div>
  )
}

/** A lesson row of the listening list: title, sentences · length, listened badge, "Nghe". */
function ListenCard({
  lesson: l,
  info,
  mine = false,
  selecting = false,
  selected = false,
  onToggle,
  onListen,
  onEdit,
  onDelete,
}: {
  lesson: StaticLesson | MediaLesson
  info: ListenInfo | undefined
  /** A lesson from the user's own file (shows the "File của bạn" tag). */
  mine?: boolean
  /** Selection mode (to build a list): shows a checkbox instead of the buttons. */
  selecting?: boolean
  selected?: boolean
  onToggle?: () => void
  onListen: () => void
  onEdit?: () => void
  onDelete?: () => void
}) {
  const heard = info !== undefined && info.count > 0
  if (selecting) {
    return (
      <label className={`card lesson select${selected ? ' picked' : ''}`}>
        <input type="checkbox" checked={selected} onChange={onToggle} aria-label={`Chọn ${l.title}`} />
        <span className="select-title">
          <b>{l.title}</b>
          <span className="muted">
            {l.sentences.length} câu · {formatDuration(l.duration)}
          </span>
        </span>
        {heard && (
          <span className="tag ok" title="Đã nghe">
            <CheckIcon size={14} />
          </span>
        )}
      </label>
    )
  }
  return (
    <div className={`card lesson${heard ? ' done' : ''}`}>
      <div>
        <h3>{l.title}</h3>
        <span className="muted">
          {l.sentences.length} câu · {formatDuration(l.duration)}{' '}
        </span>
        {mine && <span className="tag">File của bạn</span>}
        {info?.position !== undefined && (
          <span className="muted resume-at" title={`Dừng ở ${formatDuration(info.position)}`}>
            {' '}
            <PausedIcon /> {formatDuration(info.position)}
          </span>
        )}
      </div>
      <div className="row">
        {heard && (
          <span className="tag ok" title={`Đã nghe ${info.count} lần`} aria-label={`Đã nghe ${info.count} lần`}>
            <CheckIcon size={14} />
            {info.count > 1 && <span> {info.count}</span>}
          </span>
        )}
        {onEdit && (
          <button className="btn" onClick={onEdit}>
            Chỉnh sửa
          </button>
        )}
        {onDelete && (
          <button className="btn" onClick={onDelete}>
            Xóa
          </button>
        )}
        <button
          className="btn primary icon"
          aria-label={`${info?.position !== undefined ? 'Nghe tiếp' : 'Nghe'}: ${l.title}`}
          title={info?.position !== undefined ? 'Nghe tiếp' : 'Nghe'}
          onClick={onListen}
        >
          {info?.position !== undefined ? <PlayIcon /> : <HeadphonesIcon />}
        </button>
      </div>
    </div>
  )
}

function StaticLessonCard({
  lesson: l,
  done,
  attempts,
  onStart,
  onEdit,
  onDelete,
}: {
  lesson: StaticLesson
  done: LessonDone | undefined
  attempts: number[] | undefined
  onStart: () => void
  onEdit?: () => void
  onDelete?: () => void
}) {
  return (
    <div className={`card lesson${done ? ' done' : ''}`}>
      <div>
        <h3>{l.title}</h3>
        <span className="muted">{l.sentences.length} câu</span>
        {attempts && attempts.length > 0 && <AttemptSquares scores={attempts} />}
      </div>
      <div className="row">
        {done ? <span className="tag">Đã qua · {done.best}</span> : <span className="muted" aria-hidden="true">›</span>}
        {onEdit && (
          <button className="btn" onClick={onEdit}>
            Chỉnh sửa
          </button>
        )}
        {onDelete && (
          <button className="btn" onClick={onDelete}>
            Xóa
          </button>
        )}
        <button className="btn primary" onClick={onStart}>
          Luyện tập
        </button>
      </div>
    </div>
  )
}

/** Squares shown per lesson row; older attempts are summarised as "+N". */
const MAX_SQUARES = 10

/** Colour class of an attempt: below the pass mark, passed, or excellent. */
const scoreClass = (score: number) => (score < PASS_SCORE ? 'low' : score < 90 ? 'mid' : 'high')

function AttemptSquares({ scores }: { scores: number[] }) {
  const hidden = Math.max(0, scores.length - MAX_SQUARES)
  return (
    <div className="attempts" role="group" aria-label={`${scores.length} lần luyện`}>
      {hidden > 0 && <span className="attempts-more">+{hidden}</span>}
      {scores.slice(hidden).map((score, i) => {
        const label = `Lần ${hidden + i + 1}: ${Math.round(score)} điểm`
        return <span key={hidden + i} className={`attempt ${scoreClass(score)}`} title={label} aria-label={label} role="img" />
      })}
    </div>
  )
}

/** The tab icons of the listening app (the full name is the tab's aria-label). */
function TabIcon({ id }: { id: HomeTab }) {
  return id === 'recent' ? <HistoryIcon /> : <HeadphonesIcon />
}

/** The level list opened by the menu icon: "Tất cả" and one line per level ("A1 (5 bài)"). */
function LevelMenu({
  counts,
  total,
  value,
  onPick,
  onClose,
}: {
  counts: { level: Level; count: number }[]
  total: number
  value: Level | null
  onPick: (level: Level | null) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })
  useEffect(() => {
    const onDown = (e: Event) => {
      const target = e.target as HTMLElement
      if (!ref.current?.contains(target) && !target.closest?.('[data-menu="level"]')) closeRef.current()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current()
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [])
  return (
    <div className="level-menu" role="listbox" aria-label="Trình độ" ref={ref}>
      <button role="option" aria-selected={value === null} className={value === null ? 'on' : ''} onClick={() => onPick(null)}>
        Tất cả ({total} bài)
      </button>
      {counts.map((c) => (
        <button key={c.level} role="option" aria-selected={value === c.level} className={value === c.level ? 'on' : ''} onClick={() => onPick(c.level)}>
          {levelLabel(c.level, c.count)}
        </button>
      ))}
    </div>
  )
}
