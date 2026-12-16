import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { useKept } from '../hooks/useKept.ts'
import { useLang } from '../hooks/useLang.ts'
import { useCachedAudio } from '../hooks/useCachedAudio.ts'
import { useDownloads } from '../hooks/useDownloads.ts'
import { useOfflineMusic } from '../hooks/useOfflineMusic.ts'
import { OfflineRing } from './OfflineRing.tsx'
import { browserEnv } from '../lib/offline.ts'
import { assetUrl } from '../lib/catalog.ts'
import type { Messages } from '../lib/messages.ts'
import type { LoadedCatalog } from '../lib/catalog.ts'
import { currentLesson, defaultTab, nextSort, orderedLessons, sortByLessonOrder, stepTab, tabsFor, unfinishedLessons, type HomeTab, type SortOrder } from '../lib/homeTabs.ts'
import { checkPassword, isClosed, unlockToken, listFolders, loadUnlocked, lessonsInFolder, openLessons, saveUnlocked } from '../lib/folders.ts'
import { groupStaticLessons } from '../lib/lessonGroups.ts'
import { formatDuration } from '../lib/listen.ts'
import type { Dictations } from '../lib/dictate.ts'
import { resumeDictation } from '../lib/dictate.ts'
import { PASS_SCORE, type LessonDone, type ListenInfo, type Progress } from '../lib/progress.ts'
import { LESSON_SOURCES, referenceOf, type LessonSourceId } from '../lib/sources.ts'
import type { Lesson, MediaLesson, StaticLesson } from '../lib/types.ts'
import { matchesQuery } from '../lib/search.ts'
import { Words } from './Words.tsx'
import { Achievements } from './Achievements.tsx'
import { loadVocabRead } from '../lib/vocabRead.ts'
import { favoritesFirst, loadFavorites, loadSeeded, saveFavorites, saveSeeded, seedStarred, toggleFolder, toggleLesson, toggleWord, type Favorites } from '../lib/favorites.ts'
import { BackIcon, BookIcon, DownloadIcon, ChevronIcon, FavoriteIcon, InfoIcon, InProgressIcon, LinkIcon, SettingsIcon, SortIcon, SearchIcon, VisibilityIcon, XIcon, CheckAllIcon, CheckIcon, HeadphonesIcon, HistoryIcon, ListChecksIcon, LockIcon, MenuIcon, PencilIcon, TrophyIcon, UnlockIcon } from './icons.tsx'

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
  /** Dictation of a lesson of the listening list (continues where it was left when it is unfinished). */
  onDictate: (lesson: StaticLesson | MediaLesson) => void
  /** Unfinished dictations, to show where they stopped. */
  dictations: Dictations
  /** Listening: open the player for a lesson. */
  onListen: (lesson: StaticLesson | MediaLesson) => void
  /** Listening: play several lessons one after another (the learner's selection, in list order). */
  onListenMany: (lessons: (StaticLesson | MediaLesson)[]) => void
  /** Open the vocabulary screen of a lesson. */
  onVocab: (lesson: StaticLesson | MediaLesson) => void
  onEdit: (lesson: MediaLesson) => void
  /** Admin only (dev + ?admin=khóa): edit a catalog lesson. Absent for learners. */
  onEditStatic?: (lesson: StaticLesson) => void
  /** Admin only (dev + ?admin=khóa): remove a catalog lesson. Absent for learners. */
  onDeleteStatic?: (lesson: StaticLesson) => void
  onDelete: (lesson: MediaLesson) => void
  onNew: () => void
  /** Admin only: create a folder (optional password) in the catalog. Resolves to an error message, or null when done. */
  onCreateFolder?: (name: string, password: string) => Promise<string | null>
  /** Admin only: set (a string) or remove (null) the password of a folder. Resolves to an error message, or null when done. */
  onSetFolderPassword?: (name: string, password: string | null) => Promise<string | null>
  /** Admin only: hide (true) or show (false) a folder on the website. Resolves to an error message, or null when done. */
  onSetFolderHidden?: (name: string, hidden: boolean) => Promise<string | null>
  /** Admin only: swap the places of two folders in the list. Resolves to an error message, or null when done. */
  onSwapFolders?: (name: string, other: string) => Promise<string | null>
  /** Admin only: put a lesson at the top or the bottom of its folder. */
  onMoveStatic?: (lesson: StaticLesson, to: 'top' | 'bottom') => void
  tab: HomeTab
  onTab: (tab: HomeTab) => void
  /** The folder opened from the Menu tab (null = none); kept by the app so that coming back from a lesson returns to it. */
  folder: string | null
  onFolder: (name: string | null) => void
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
  onDictate,
  dictations,
  onListen,
  onListenMany,
  onVocab,
  onEdit,
  onEditStatic,
  onDeleteStatic,
  onDelete,
  onNew,
  onCreateFolder,
  onSetFolderPassword,
  onSetFolderHidden,
  onSwapFolders,
  onMoveStatic,
  tab: requestedTab,
  onTab,
  folder: folderFilter,
  onFolder: setFolderFilter,
}: Props) {
  const { m } = useLang()
  const tabs = tabsFor(dictation)
  // Listening: the folder picked in the Menu tab (null = every open folder), and the folders unlocked on this device.
  const [favorites, setFavorites] = useState<Favorites>(loadFavorites)
  const changeFavorites = (next: Favorites) => {
    setFavorites(next)
    saveFavorites(next)
  }
  const starWord = useCallback((word: string) => {
    setFavorites((f) => {
      const next = toggleWord(f, word)
      saveFavorites(next)
      return next
    })
  }, [])
  const [unlocked, setUnlocked] = useState<Set<string>>(loadUnlocked)
  // Download icons: the learner asks for a folder or a lesson, and its audio (with the background music) is fetched in the background.
  // The lessons of the folders that are open: one list per catalog / unlock change, not one per render (the Từ vựng tab gathers 6,000+ words from it).
  const openList = useMemo(() => (catalog ? openLessons(catalog.lessons, catalog.folders, unlocked) : []), [catalog, unlocked])
  const folderAudio = useMemo(() => {
    const open = openList
    return new Map(listFolders(open, catalog?.folders ?? []).map((f) => [f.name, lessonsInFolder(open, f.name).map((l) => assetUrl(l.audioUrl))]))
  }, [catalog, openList])
  // Words a lesson marked with "*" are starred once, the first time the lesson is open to this learner.
  useEffect(() => {
    const starred = openList.flatMap((l) => l.vocab?.filter((v) => v.star).map((v) => v.word) ?? [])
    if (starred.length === 0) return
    const seeded = loadSeeded()
    const result = seedStarred(loadFavorites(), starred, seeded)
    if (result.seeded === seeded) return
    saveFavorites(result.favorites)
    saveSeeded(result.seeded)
    setFavorites(result.favorites)
  }, [openList])
  const [wanted, setWanted] = useState<string[]>([]) // files asked for during this visit (they stay stored afterwards)
  const downloads = useDownloads(wanted)
  useOfflineMusic(wanted.length > 0 && downloads.status === 'done') // the music follows the lessons; tracks already stored are skipped
  const storedAudio = useCachedAudio([...new Set([...folderAudio.values()].flat())], downloads.cached.size)
  const wantedSet = useMemo(() => new Set(wanted), [wanted])
  const canDownload = browserEnv().hasWorker()
  /**
   * What stands by a folder or a lesson: a green circle (all its files are stored), the progress circle (being fetched),
   * or the download button. `size` is the icon size; a long list asks first because it uses the learner's data.
   */
  const downloadStatus = (urls: string[], name: string, size: number): ReactNode => {
    if (urls.length === 0) return null
    const have = urls.filter((u) => storedAudio.has(u) || downloads.cached.has(u)).length
    const todo = urls.length - have
    if (todo > 0 && !(downloads.status !== 'off' && urls.every((u) => wantedSet.has(u)))) {
      const title = canDownload ? m.home.downloadFolder(todo) : m.home.downloadUnavailable
      return (
        <button
          className="fav-mini offline-download"
          aria-label={`${title}: ${name}`}
          title={title}
          disabled={!canDownload}
          onClick={() => {
            if (todo > 30 && !window.confirm(m.home.downloadConfirm(name, todo))) return
            setWanted((list) => [...new Set([...urls, ...list])])
          }}
        >
          <DownloadIcon size={size} />
        </button>
      )
    }
    const status = todo === 0 ? 'done' : downloads.status === 'failed' ? 'failed' : 'running'
    const label = status === 'done' ? m.listen.offline.done(urls.length) : status === 'failed' ? m.listen.offline.failed(have, urls.length) : m.listen.offline.running(have, urls.length)
    return (
      <span className="offline-mini" role="img" aria-label={label} title={label}>
        <OfflineRing fill={have / urls.length} status={status} size={size - 2} solid />
      </span>
    )
  }
  const folderStatus = (name: string): ReactNode => downloadStatus(folderAudio.get(name) ?? [], name, 16)
  // Lessons whose vocabulary was read to the end (the book button turns green); read again whenever Home appears.
  const [vocabRead] = useState<Set<string>>(loadVocabRead)
  const [asking, setAsking] = useState<string | null>(null)
  // Typing-to-find (tabs Nghe and Gần đây): the magnifier opens the search bar; closing it clears the filter.
  // The Nghe tab and the Gần đây tab each have their own bar and their own text.
  const [listenOpen, setListenOpen] = useKept('home.listenOpen', false)
  const [query, setQuery] = useKept('home.query', '')
  // Sorting by the lesson's place in the series (Nghe: null = the list's own order) or listened (Gần đây: newest first until changed).
  const [listenSort, setListenSort] = useKept<SortOrder | null>('home.listenSort', null)
  // The gear under the tabs opens sort | search (select is always beside it); each of the two tabs has its own.
  const [listenTools, setListenTools] = useKept('home.listenTools', false)
  // Only the lessons marked as favourite (a star in the tools of each tab).
  const [listenFav, setListenFav] = useKept('home.listenFav', false)
  // Only the lessons listened to halfway (there is a place to continue from).
  const [listenHalf, setListenHalf] = useKept('home.listenHalf', false)
  const [newFolder, setNewFolder] = useState('')
  const [newFolderPassword, setNewFolderPassword] = useState('')
  const [newFolderError, setNewFolderError] = useState('')
  // Admin: the folder whose password is being changed, the text typed, and the last error.
  const [lockEdit, setLockEdit] = useState<string | null>(null)
  const [lockText, setLockText] = useState('')
  const [lockError, setLockError] = useState('')
  const [password, setPassword] = useState('')
  const [passwordError, setPasswordError] = useState(false)
  // Listening: pick several lessons to play as a list.
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [recentSelecting, setRecentSelecting] = useState(false)
  const [recentSelected, setRecentSelected] = useState<ReadonlySet<string>>(new Set())
  const toggleIn = (setIds: (update: (set: ReadonlySet<string>) => ReadonlySet<string>) => void, id: string) =>
    setIds((set) => {
      const next = new Set(set)
      if (!next.delete(id)) next.add(id)
      return next
    })
  const toggleSelected = (id: string) => toggleIn(setSelected, id)
  // A tab that does not exist in this mode (e.g. after the flag changed) falls back to the first one.
  const tab = tabs.some((t) => t.id === requestedTab) ? requestedTab : defaultTab(dictation)

  function openFolder(name: string | null) {
    setFolderFilter(name)
    setAsking(null)
    onTab('listen')
  }

  /** Back from a folder to the Menu tab (the folder list). */
  function closeFolder() {
    setFolderFilter(null)
    setAsking(null)
    onTab('menu')
  }

  async function createFolder(e: FormEvent) {
    e.preventDefault()
    if (!onCreateFolder) return
    const error = await onCreateFolder(newFolder, newFolderPassword)
    setNewFolderError(error ?? '')
    if (!error) {
      setNewFolder('')
      setNewFolderPassword('')
    }
  }

  async function saveLock(e: FormEvent, name: string, password: string | null) {
    e.preventDefault()
    if (!onSetFolderPassword) return
    const error = await onSetFolderPassword(name, password)
    setLockError(error ?? '')
    if (!error) {
      setLockEdit(null)
      setLockText('')
    }
  }

  function pickFolder(name: string) {
    if (isFolderClosed(name)) {
      setAsking(asking === name ? null : name)
      setPassword('')
      setPasswordError(false)
    } else {
      openFolder(name)
    }
  }

  function tryUnlock(e: FormEvent, name: string) {
    e.preventDefault()
    const def = defs.find((d) => d.name === name)
    const lock = def?.lock
    if (!def || !lock || !checkPassword(lock, password)) {
      setPasswordError(true)
      return
    }
    const next = new Set(unlocked).add(unlockToken(def))
    setUnlocked(next)
    saveUnlocked(next)
    setPassword('')
    openFolder(name)
  }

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
  const defs = catalog?.folders ?? []
  // The admin (dev + ?admin=khóa) sees every folder, so a password can be changed or removed from a lesson of it.
  const isFolderClosed = (name: string) => onEditStatic === undefined && isClosed(defs, unlocked, name)
  // The admin sees (and orders) the folders in the catalog's own order; learners get their favourites first.
  const allFolders = catalog ? listFolders(catalog.lessons, defs, onEditStatic !== undefined) : []
  const folders = onEditStatic !== undefined ? allFolders : favoritesFirst(allFolders, (f) => favorites.folders.includes(f.name))
  // A filter whose folder is gone (catalog changed) or closed shows everything.
  const activeFolder =
    !dictation && folderFilter !== null && folders.some((f) => f.name === folderFilter) && !isFolderClosed(folderFilter) ? folderFilter : null
  const isHalfway = (id: string) => Object.hasOwn(progress.listens, id) && progress.listens[id].position !== undefined
  const sortedByAdded = <L extends { title: string }>(lessons: L[]): L[] => (listenSort === null ? lessons : sortByLessonOrder(lessons, listenSort))
  const groups: { name: string; lessons: StaticLesson[] }[] = !catalog
    ? []
    : dictation
      ? groupStaticLessons(catalog.lessons).map((g) => ({ name: g.level, lessons: g.lessons }))
      : folders
          .filter((f) => f.count > 0 && !isFolderClosed(f.name) && (activeFolder === null || f.name === activeFolder))
          .map((f) => ({
            name: f.name,
            lessons: favoritesFirst(
              sortedByAdded(groupStaticLessons(lessonsInFolder(catalog.lessons, f.name)).flatMap((g) => g.lessons)),
              (l) => favorites.lessons.includes(l.id),
            ),
          }))
  // The search keeps the lessons whose title (or folder name) has every word typed.
  const levels = dictation
    ? groups
    : groups
        .map((g) => ({ ...g, lessons: g.lessons.filter((l) => matchesQuery(query, l.title, g.name) && (!listenFav || favorites.lessons.includes(l.id)) && (!listenHalf || isHalfway(l.id))) }))
        .filter((g) => g.lessons.length > 0)
  const shownMine = dictation ? userLessons : listenFav || listenHalf ? [] : userLessons.filter((l) => matchesQuery(query, l.title))
  /** The dictation of the whole lesson was finished at least once. */
  const isWritten = (id: string) => Object.hasOwn(progress.history, id) && progress.history[id].length > 0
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
        onVocab={() => onVocab(l)}
        onDictate={() => onDictate(l)}
        dictated={resumeDictation(dictations, l.id, l.sentences.length)}
        dictationDone={isWritten(l.id)}
        vocabRead={vocabRead.has(l.id)}
        favorite={favorites.lessons.includes(l.id)}
        onFavorite={() => changeFavorites(toggleLesson(favorites, l.id))}
        offline={downloadStatus([assetUrl(l.audioUrl)], l.title, 16)}
        onEdit={onEditStatic && (() => onEditStatic(l))}
        onDelete={onDeleteStatic && (() => onDeleteStatic(l))}
        onMove={onMoveStatic && ((to) => onMoveStatic(l, to))}
      />
    )
  // The lesson to continue (missing while the catalog loads).
  const current = catalog ? currentLesson(catalog.lessons, isDone) : undefined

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
      {catalog === null && <p className="status">{m.home.loadingLessons}</p>}
      {catalog?.error && <p className="muted">{m.home.loadError}</p>}
      {catalog && !catalog.error && levels.length === 0 && (
        <p className="muted">
          {listenHalf
            ? m.home.noHalf
            : listenFav
            ? m.home.noFavorite
            : query.trim()
              ? m.home.noMatch(query.trim())
              : m.home.noLessons}
        </p>
      )}
      {levels.map((g) => (
        <div className="stack" key={g.name}>
          {levels.length > 1 && !activeFolder && <h3 className="group-title">{g.name}</h3>}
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
      {shownMine.map((l) =>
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
            onVocab={() => onVocab(l)}
            onDictate={() => onDictate(l)}
            dictated={resumeDictation(dictations, l.id, l.sentences.length)}
            dictationDone={isWritten(l.id)}
            vocabRead={vocabRead.has(l.id)}
            onEdit={() => onEdit(l)}
            onDelete={() => onDelete(l)}
          />
        ),
      )}
    </section>
  )

  // Every lesson that can be listened to, in the order the lists show them.
  const listenable: (StaticLesson | MediaLesson)[] = [...(dictation ? orderedLessons(catalog?.lessons ?? []) : levels.flatMap((g) => g.lessons)), ...shownMine]
  const canSearch = !dictation && catalog !== null && catalog.lessons.length > 3
  const listenSearch = searchUi(listenOpen, query, setListenOpen, setQuery, m.tools)
  // The Gần đây tab: only what was left half-done (a listen or a dictation stopped part-way).
  const recent = unfinishedLessons<StaticLesson | MediaLesson>([...openLessons(catalog?.lessons ?? [], defs, unlocked), ...userLessons], progress.listens, dictations)
  // The Nghe tab and the Gần đây tab each have their own selection, like their own search.
  const listenSelect = selectUi(listenable, selecting, setSelecting, selected, setSelected, onListenMany, m.tools)
  const recentSelect = selectUi(recent, recentSelecting, setRecentSelecting, recentSelected, setRecentSelected, onListenMany, m.tools)


  return (
    <div className="stack">
      <div
        className="tabs"
        role="tablist"
        aria-label={m.tabs.nav}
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
            aria-label={m.tabs[t.id as keyof typeof m.tabs]}
            title={m.tabs[t.id as keyof typeof m.tabs]}
            onClick={() => onTab(t.id)}
          >
            {dictation ? t.label : <TabIcon id={t.id} />}
          </button>
        ))}
      </div>

      <div className="stack" id="home-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'learning' && (
          <>
            {catalog === null && <p className="status">{m.home.loading}</p>}
            {catalog?.error && <p className="muted">{m.home.loadError}</p>}
            {catalog && !catalog.error && !current && <p className="muted">{m.home.noLessons}</p>}
            {current && rowFor(current)}
          </>
        )}

        {(tab === 'lessons' || tab === 'listen') && (
          <>
            {tab === 'listen' && ((!dictation && activeFolder) || listenable.length > 1 || canSearch || listenFav || listenHalf) && (
              <div className="home-tools">
              <div className="row tools-row">
                {!dictation && activeFolder && (
                  <button className="btn chip" aria-label={m.home.folderBackAria(activeFolder)} title={m.home.folderBackTitle(activeFolder)} onClick={() => closeFolder()}>
                    <BackIcon size={18} />
                  </button>
                )}
                {listenable.length > 1 && listenSelect.button}
                <ToolsButton open={listenTools} active={listenSort !== null || listenFav || listenHalf} onClick={() => setListenTools(!listenTools)} />
                {listenTools && <FavoriteFilter on={listenFav} onClick={() => setListenFav(!listenFav)} />}
                {listenTools && <HalfwayFilter on={listenHalf} onClick={() => setListenHalf(!listenHalf)} />}
                {listenTools && listenable.length > 1 && <SortButton order={listenSort} onClick={() => setListenSort(nextSort(listenSort))} />}
                {listenTools && canSearch && listenSearch.button}
              </div>
              {canSearch && listenOpen && listenSearch.bar}
              </div>
            )}
            {sourcesSection}
            {catalogList}
            {mineSection}
          </>
        )}

        {tab === 'menu' && (
          <>
            {catalog === null && <p className="status">{m.home.loading}</p>}
            {catalog && folders.length === 0 && <p className="muted">{m.home.noFolders}</p>}
            {onCreateFolder && (
              <form className="card folder-lock" onSubmit={(e) => void createFolder(e)}>
                <input
                  type="text"
                  value={newFolder}
                  maxLength={30}
                  autoComplete="off"
                  onChange={(e) => setNewFolder(e.target.value)}
                  aria-label="Tên thư mục mới"
                  placeholder="Tên thư mục mới"
                />
                {onSetFolderPassword && (
                  <input
                    type="text"
                    value={newFolderPassword}
                    autoComplete="off"
                    onChange={(e) => setNewFolderPassword(e.target.value)}
                    aria-label="Mật khẩu thư mục (tùy chọn)"
                    placeholder="Mật khẩu (tùy chọn)"
                  />
                )}
                <button className="btn primary icon" type="submit" disabled={!newFolder.trim()} aria-label="Tạo thư mục" title="Tạo thư mục">
                  <CheckIcon />
                </button>
                {newFolderError && (
                  <p className="err" role="alert">
                    {newFolderError}
                  </p>
                )}
              </form>
            )}
            <div className="stack">
              {folders.map((f, index) => {
                const closed = isFolderClosed(f.name)
                return (
                  <div className="stack tight" key={f.name}>
                    <div className={`card folder${f.hidden ? ' is-hidden' : ''}`}>
                    {onSwapFolders && (
                      <span className="folder-move">
                        <button
                          className="fav-mini"
                          disabled={index === 0}
                          aria-label={`Đưa thư mục ${f.name} lên trên`}
                          title="Lên trên"
                          onClick={() => void onSwapFolders(f.name, folders[index - 1].name).then((error) => setNewFolderError(error ?? ''))}
                        >
                          <ChevronIcon size={16} />
                        </button>
                        <button
                          className="fav-mini"
                          disabled={index === folders.length - 1}
                          aria-label={`Đưa thư mục ${f.name} xuống dưới`}
                          title="Xuống dưới"
                          onClick={() => void onSwapFolders(f.name, folders[index + 1].name).then((error) => setNewFolderError(error ?? ''))}
                        >
                          <ChevronIcon size={16} down />
                        </button>
                      </span>
                    )}
                    <button
                      className="fav-mini"
                      aria-pressed={favorites.folders.includes(f.name)}
                      aria-label={`${m.home.favorite(favorites.folders.includes(f.name))}: ${f.name}`}
                      title={m.home.favoriteTitle(favorites.folders.includes(f.name))}
                      onClick={() => changeFavorites(toggleFolder(favorites, f.name))}
                    >
                      <FavoriteIcon size={18} filled={favorites.folders.includes(f.name)} />
                    </button>
                    <button
                      className="folder-btn"
                      aria-label={`${m.home.folderAria(f.name, f.count, f.locked ? (closed ? 'closed' : 'open') : 'none')}${f.hidden ? ', đang ẩn với người học' : ''}`}
                      aria-expanded={closed ? asking === f.name : undefined}
                      onClick={() => pickFolder(f.name)}
                    >
                      <span className="folder-name">{f.name}</span>
                      <span className="muted">{m.home.lessonsCount(f.count)}</span>
                      {f.locked && !onSetFolderPassword && (closed ? <LockIcon /> : <UnlockIcon />)}
                    </button>
                    {!closed && folderStatus(f.name)}
                    {onSetFolderHidden && (
                      <button
                        className="fav-mini"
                        aria-pressed={f.hidden}
                        aria-label={`${f.hidden ? 'Hiện' : 'Ẩn'} thư mục ${f.name} trên website`}
                        title={f.hidden ? 'Đang ẩn với người học. Bấm để hiện' : 'Đang hiện. Bấm để ẩn với người học'}
                        onClick={() => void onSetFolderHidden(f.name, !f.hidden).then((error) => setNewFolderError(error ?? ''))}
                      >
                        <VisibilityIcon size={18} off={f.hidden} />
                      </button>
                    )}
                    {onSetFolderPassword && (
                      <button
                        className="fav-mini"
                        aria-pressed={lockEdit === f.name}
                        aria-label={`Mật khẩu thư mục ${f.name}${f.locked ? ' (đang có mật khẩu)' : ' (chưa có)'}`}
                        title={f.locked ? 'Đổi hoặc bỏ mật khẩu' : 'Đặt mật khẩu'}
                        onClick={() => {
                          setLockEdit(lockEdit === f.name ? null : f.name)
                          setLockText('')
                          setLockError('')
                        }}
                      >
                        {f.locked ? <LockIcon size={18} /> : <UnlockIcon size={18} />}
                      </button>
                    )}
                    </div>
                    {onSetFolderPassword && lockEdit === f.name && (
                      <form className="card folder-lock" onSubmit={(e) => void saveLock(e, f.name, lockText)}>
                        <input
                          type="text"
                          autoFocus
                          autoComplete="off"
                          value={lockText}
                          onChange={(e) => setLockText(e.target.value)}
                          aria-label={`Mật khẩu mới của thư mục ${f.name}`}
                          placeholder={f.locked ? 'Mật khẩu mới (để đổi)' : 'Mật khẩu mới'}
                        />
                        <button className="btn primary icon" type="submit" disabled={lockText === ''} aria-label="Lưu mật khẩu" title="Lưu mật khẩu">
                          <CheckIcon />
                        </button>
                        {f.locked && (
                          <button className="btn icon" type="button" aria-label="Bỏ mật khẩu" title="Bỏ mật khẩu" onClick={(e) => void saveLock(e, f.name, null)}>
                            <UnlockIcon />
                          </button>
                        )}
                        {lockError && (
                          <p className="err" role="alert">
                            {lockError}
                          </p>
                        )}
                      </form>
                    )}
                    {asking === f.name && closed && (
                      <form className="card folder-lock" onSubmit={(e) => tryUnlock(e, f.name)}>
                        <input
                          type="password"
                          autoFocus
                          autoComplete="off"
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value)
                            setPasswordError(false)
                          }}
                          aria-label={m.home.passwordFor(f.name)}
                          placeholder={m.home.passwordPlaceholder}
                        />
                        <button className="btn primary icon" type="submit" aria-label={m.home.openFolder} title={m.home.openFolder}>
                          <CheckIcon />
                        </button>
                        {passwordError && (
                          <p className="err" role="alert">
                            {m.home.wrongPassword}
                          </p>
                        )}
                      </form>
                    )}
                  </div>
                )
              })}
            </div>
          </>
        )}

        {tab === 'words' && (
          <>
            {catalog === null && <p className="status">{m.home.loading}</p>}
            {catalog?.error && <p className="muted">{m.home.loadError}</p>}
            {catalog && !catalog.error && <Words lessons={openList} onOpenLesson={onListen} starred={favorites.words} onStar={starWord} />}
          </>
        )}

        {tab === 'achievements' && (
          <>
            {catalog === null && <p className="status">{m.home.loading}</p>}
            {catalog?.error && <p className="muted">{m.home.loadError}</p>}
            {catalog && !catalog.error && (
              <Achievements lessons={[...openList, ...userLessons]} progress={progress} vocabRead={vocabRead} onVocab={onVocab} onListen={onListen} onDictate={onDictate} />
            )}
          </>
        )}

        {tab === 'recent' && (
          <>
            {recent.length > 1 && (
              <div className="home-tools">
                <div className="row tools-row">{recentSelect.button}</div>
              </div>
            )}
            {recent.length === 0 && <p className="muted">{m.home.recentEmpty}</p>}
            {recent.map((l) => (
              <ListenCard
                key={l.id}
                lesson={l}
                info={listenInfo(l.id)}
                mine={l.kind === 'media'}
                onListen={() => onListen(l)}
                onVocab={() => onVocab(l)}
                onDictate={() => onDictate(l)}
                dictated={resumeDictation(dictations, l.id, l.sentences.length)}
                dictationDone={isWritten(l.id)}
                vocabRead={vocabRead.has(l.id)}
                selecting={recentSelecting}
                selected={recentSelected.has(l.id)}
                onToggle={() => toggleIn(setRecentSelected, l.id)}
              />
            ))}
          </>
        )}

      </div>

      {message && (
        <p className="err" role="alert">
          {message}
        </p>
      )}

      {tab === 'recent' ? recentSelect.bar : listenSelect.bar}
    </div>
  )
}

/** The gear that opens or closes the sort and search tools (select stays next to it); marked while a sort is on but folded away. */
function ToolsButton({ open, active, onClick }: { open: boolean; active: boolean; onClick: () => void }) {
  const { m } = useLang()
  return (
    <button
      className={`btn chip icon-chip${active && !open ? ' tools-on' : ''}`}
      aria-pressed={open}
      aria-expanded={open}
      aria-label={open ? m.tools.closeAria : m.tools.openAria}
      title={open ? m.tools.closeTitle : m.tools.openTitle}
      onClick={onClick}
    >
      <SettingsIcon />
    </button>
  )
}

/** Show only the favourite lessons (the star in the tools). */
function FavoriteFilter({ on, onClick }: { on: boolean; onClick: () => void }) {
  const { m } = useLang()
  return (
    <button
      className="btn chip icon-chip"
      aria-pressed={on}
      aria-label={on ? m.tools.favOnAria : m.tools.favOffAria}
      title={on ? m.tools.showAll : m.tools.favOffAria}
      onClick={onClick}
    >
      <FavoriteIcon filled={on} />
    </button>
  )
}

/** Show only the lessons listened to halfway (the half-filled circle in the tools). */
function HalfwayFilter({ on, onClick }: { on: boolean; onClick: () => void }) {
  const { m } = useLang()
  return (
    <button
      className="btn chip icon-chip"
      aria-pressed={on}
      aria-label={on ? m.tools.halfOnAria : m.tools.halfOffAria}
      title={on ? m.tools.showAll : m.tools.halfTitle}
      onClick={onClick}
    >
      <InProgressIcon />
    </button>
  )
}

/** The sort button: pressed while a sort is on; its label says what it does now. */
function SortButton({ order, pressed = order !== null, onClick }: { order: SortOrder | null; pressed?: boolean; onClick: () => void }) {
  const { m } = useLang()
  const now = order === 'newest' ? m.tools.sortNewest : order === 'oldest' ? m.tools.sortOldest : m.tools.sortDefault
  return (
    <button className="btn chip icon-chip" aria-pressed={pressed} aria-label={m.tools.sort(now)} title={m.tools.sortTitle(now)} onClick={onClick}>
      <SortIcon />
    </button>
  )
}

/** A lesson row of the listening list: title, sentences · length, listened badge, "Nghe". */
/** The selection mode of one tab: its button, and the bar with "select all" and "listen to the list". */
function selectUi(
  items: readonly (StaticLesson | MediaLesson)[],
  selecting: boolean,
  setSelecting: (on: boolean) => void,
  selected: ReadonlySet<string>,
  setSelected: (ids: ReadonlySet<string>) => void,
  onListenMany: (lessons: (StaticLesson | MediaLesson)[]) => void,
  t: Messages['tools'],
) {
  const chosen = items.filter((l) => selected.has(l.id))
  const allChosen = items.length > 0 && chosen.length === items.length
  return {
    button: (
      <button
        className="btn chip icon-chip"
        aria-pressed={selecting}
        aria-label={selecting ? t.selectDone : t.selectOff}
        title={selecting ? t.selectDoneTitle : t.selectOff}
        onClick={() => {
          setSelecting(!selecting)
          setSelected(new Set())
        }}
      >
        {selecting ? <CheckIcon /> : <ListChecksIcon />}
      </button>
    ),
    bar: selecting && (
      <div className="select-bar" role="group" aria-label={t.selectGroup}>
        <span>
          {chosen.length}/{items.length}
        </span>
        <button
          className="btn icon"
          aria-label={allChosen ? t.selectNone : t.selectAll}
          title={allChosen ? t.selectNone : t.selectAll}
          aria-pressed={allChosen}
          onClick={() => setSelected(allChosen ? new Set() : new Set(items.map((l) => l.id)))}
        >
          <CheckAllIcon />
        </button>
        <button
          className="btn primary icon"
          disabled={chosen.length === 0}
          aria-label={t.playList(chosen.length)}
          title={t.playListTitle}
          onClick={() => onListenMany(chosen)}
        >
          <HeadphonesIcon />
          {chosen.length > 0 && <span className="count">{chosen.length}</span>}
        </button>
      </div>
    ),
  }
}

/** The magnifier button and the search bar of one tab; closing the bar clears its text. */
function searchUi(open: boolean, query: string, setOpen: (open: boolean) => void, setQuery: (query: string) => void, t: Messages['tools']) {
  return {
    button: (
      <button
        className="btn chip icon-chip"
        aria-pressed={open}
        aria-expanded={open}
        aria-label={open ? t.searchClose : t.searchOpen}
        title={open ? t.searchCloseTitle : t.searchOpen}
        onClick={() => {
          setOpen(!open)
          setQuery('')
        }}
      >
        <SearchIcon />
      </button>
    ),
    bar: <SearchBox value={query} onChange={setQuery} label={t.searchLabel} placeholder={t.searchPlaceholder} clearLabel={t.searchClear} />,
  }
}

/** A small search field with a magnifier and a clear button. */
function SearchBox({ value, onChange, label, placeholder, clearLabel }: { value: string; onChange: (v: string) => void; label: string; placeholder: string; clearLabel: string }) {
  return (
    <div className="searchbox">
      <SearchIcon size={18} />
      <input type="search" autoFocus value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} placeholder={placeholder} autoComplete="off" spellCheck={false} />
      {value !== '' && (
        <button type="button" className="fav-mini" aria-label={clearLabel} title={clearLabel} onClick={() => onChange('')}>
          <XIcon size={16} />
        </button>
      )}
    </div>
  )
}

function ListenCard({
  lesson: l,
  info,
  mine = false,
  selecting = false,
  selected = false,
  onToggle,
  onListen,
  onVocab,
  onDictate,
  dictated = null,
  dictationDone = false,
  vocabRead = false,
  onEdit,
  onDelete,
  onMove,
  favorite = false,
  onFavorite,
  offline = null,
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
  onVocab?: () => void
  /** Open the dictation of this lesson. */
  onDictate?: () => void
  /** Where an unfinished dictation of this lesson stopped, or null. */
  dictated?: { next: number } | null
  /** The dictation of the whole lesson was finished: the pencil button turns green. */
  dictationDone?: boolean
  /** The vocabulary was read to the end: the book button turns green. */
  vocabRead?: boolean
  onEdit?: () => void
  onDelete?: () => void
  /** Admin only: put the lesson at the top or the bottom of its folder. */
  onMove?: (to: 'top' | 'bottom') => void
  favorite?: boolean
  onFavorite?: () => void
  /** Download state of the lesson's audio (download button, progress circle or green circle), before the title, beside the star. */
  offline?: ReactNode
}) {
  const { m } = useLang()
  const heard = info !== undefined && info.count > 0
  const vocab = l.vocab ?? []
  const reference = l.kind === 'static' ? referenceOf(l.source) : null
  const [noteOpen, setNoteOpen] = useState(false)
  if (selecting) {
    return (
      <label className={`card lesson select${selected ? ' picked' : ''}`}>
        <input type="checkbox" checked={selected} onChange={onToggle} aria-label={m.card.choose(l.title)} />
        <span className="select-title">
          <b>{l.title}</b>
          <span className="muted">
            {m.card.sentences(l.sentences.length)} · {formatDuration(l.duration)}
          </span>
        </span>
        {heard && (
          <span className="tag ok" title={m.card.heard}>
            <CheckIcon size={14} />
          </span>
        )}
      </label>
    )
  }
  return (
    <>
    <div className={`card lesson stacked${heard ? ' done' : ''}`}>
        <div className="title-row">
          {onFavorite && (
            <button
              className="fav-mini"
              aria-pressed={favorite}
              aria-label={`${m.home.favorite(favorite)}: ${l.title}`}
              title={m.home.favoriteTitle(favorite)}
              onClick={onFavorite}
            >
              <FavoriteIcon size={16} filled={favorite} />
            </button>
          )}
          {offline}
          <h3>{l.title}</h3>
        </div>
      <div className="lesson-foot">
      <div>
        <span className="muted">
          {m.card.sentences(l.sentences.length)} · {formatDuration(l.duration)}{' '}
        </span>
        {reference?.kind === 'link' && (
          <a
            className="ref-btn"
            href={reference.value}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={m.card.sourceAria(l.title)}
            title={m.card.sourceLink}
          >
            <LinkIcon size={15} />
          </a>
        )}
        {reference?.kind === 'note' && (
          <button
            className="ref-btn"
            aria-expanded={noteOpen}
            aria-label={m.card.sourceAria(l.title)}
            title={m.card.sourceNote}
            onClick={() => setNoteOpen((o) => !o)}
          >
            <InfoIcon size={15} />
          </button>
        )}
        {reference?.kind === 'note' && noteOpen && <p className="ref-note">{reference.value}</p>}
        {mine && <span className="tag">{m.card.myFile}</span>}
        {info?.position !== undefined && l.duration > 0 && (
          <div
            className="resume-bar"
            role="progressbar"
            aria-label={m.card.heardUntil(formatDuration(info.position), formatDuration(l.duration))}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(Math.min(1, info.position / l.duration) * 100)}
            title={m.card.stoppedAt(formatDuration(info.position), formatDuration(l.duration))}
          >
            <i style={{ width: `${Math.max(3, Math.min(100, (info.position / l.duration) * 100))}%` }} />
          </div>
        )}
        {dictated && (
          <span className="muted resume-at" title={m.card.dictatingAt(dictated.next + 1)}>
            {' '}
            <PencilIcon size={14} /> {dictated.next}/{l.sentences.length}
          </span>
        )}
      </div>
      <div className="row">
        {heard && (
          <span className="tag ok" title={m.card.heardTimes(info.count)} aria-label={m.card.heardTimes(info.count)}>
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
        {onMove && (
          <span className="lesson-move">
            <button className="fav-mini" aria-label={`Đưa bài lên đầu thư mục: ${l.title}`} title="Lên đầu thư mục" onClick={() => onMove('top')}>
              <ChevronIcon size={16} />
            </button>
            <button className="fav-mini" aria-label={`Đưa bài xuống cuối thư mục: ${l.title}`} title="Xuống cuối thư mục" onClick={() => onMove('bottom')}>
              <ChevronIcon size={16} down />
            </button>
          </span>
        )}
        {vocab.length > 0 && onVocab && (
          <button
            className={vocabRead ? 'btn primary icon' : 'btn icon'}
            aria-label={m.card.vocabAria(vocab.length, l.title)}
            title={m.card.vocabTitle(vocab.length)}
            onClick={onVocab}
          >
            <BookIcon />
          </button>
        )}
        {onDictate && (
          <button
            className={dictated ? 'btn icon resume-btn' : dictationDone ? 'btn primary icon' : 'btn icon'}
            aria-label={`${dictated ? m.card.dictateContinue : m.card.dictate}: ${l.title}`}
            title={dictated ? m.card.dictateContinueTitle(dictated.next + 1) : m.card.dictate}
            onClick={onDictate}
          >
            <PencilIcon />
          </button>
        )}
        <button
          className={info?.position !== undefined ? 'btn icon resume-btn' : 'btn primary icon'}
          aria-label={`${info?.position !== undefined ? m.card.listenContinue : m.card.listen}: ${l.title}`}
          title={info?.position !== undefined ? m.card.listenContinue : m.card.listen}
          onClick={onListen}
        >
          <HeadphonesIcon />
        </button>
      </div>
      </div>
    </div>
    </>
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
  return id === 'recent' ? <HistoryIcon /> : id === 'menu' ? <MenuIcon /> : id === 'words' ? <BookIcon /> : id === 'achievements' ? <TrophyIcon /> : <HeadphonesIcon />
}
