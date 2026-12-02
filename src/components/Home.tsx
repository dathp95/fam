import { useState, type FormEvent } from 'react'
import { useKept } from '../hooks/useKept.ts'
import type { LoadedCatalog } from '../lib/catalog.ts'
import { currentLesson, defaultTab, nextSort, orderedLessons, recentLessons, sortByLessonOrder, stepTab, tabsFor, type HomeTab, type SortOrder } from '../lib/homeTabs.ts'
import { checkPassword, isClosed, listFolders, loadUnlocked, lessonsInFolder, openLessons, saveUnlocked } from '../lib/folders.ts'
import { groupStaticLessons } from '../lib/lessonGroups.ts'
import { formatDuration } from '../lib/listen.ts'
import { bonusLessonId, buildBonusLesson } from '../lib/pictures.ts'
import type { Dictations } from '../lib/dictate.ts'
import { resumeDictation } from '../lib/dictate.ts'
import { PASS_SCORE, type LessonDone, type ListenInfo, type Progress } from '../lib/progress.ts'
import { LESSON_SOURCES, referenceOf, type LessonSourceId } from '../lib/sources.ts'
import type { Lesson, MediaLesson, Picture, StaticLesson } from '../lib/types.ts'
import { matchesQuery } from '../lib/search.ts'
import { favoritesFirst, loadFavorites, saveFavorites, toggleFolder, toggleLesson, type Favorites } from '../lib/favorites.ts'
import { Album } from './Album.tsx'
import { BackIcon, BookIcon, ChevronIcon, FavoriteIcon, InfoIcon, InProgressIcon, LinkIcon, SettingsIcon, SortIcon, SearchIcon, VisibilityIcon, XIcon, CheckAllIcon, CheckIcon, HeadphonesIcon, HistoryIcon, ListChecksIcon, LockIcon, MenuIcon, PencilIcon, PlayIcon, UnlockIcon } from './icons.tsx'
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
  /** Completed pictures (the album), oldest first. */
  album: Picture[]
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
  album,
  tab: requestedTab,
  onTab,
  folder: folderFilter,
  onFolder: setFolderFilter,
}: Props) {
  const tabs = tabsFor(dictation)
  // Listening: the folder picked in the Menu tab (null = every open folder), and the folders unlocked on this device.
  const [favorites, setFavorites] = useState<Favorites>(loadFavorites)
  const changeFavorites = (next: Favorites) => {
    setFavorites(next)
    saveFavorites(next)
  }
  const [unlocked, setUnlocked] = useState<Set<string>>(loadUnlocked)
  const [asking, setAsking] = useState<string | null>(null)
  // Typing-to-find (tabs Nghe and Gần đây): the magnifier opens the search bar; closing it clears the filter.
  // The Nghe tab and the Gần đây tab each have their own bar and their own text.
  const [listenOpen, setListenOpen] = useKept('home.listenOpen', false)
  const [query, setQuery] = useKept('home.query', '')
  const [recentOpen, setRecentOpen] = useKept('home.recentOpen', false)
  const [recentQuery, setRecentQuery] = useKept('home.recentQuery', '')
  // Sorting by the lesson's place in the series (Nghe: null = the list's own order) or listened (Gần đây: newest first until changed).
  const [listenSort, setListenSort] = useKept<SortOrder | null>('home.listenSort', null)
  const [recentSort, setRecentSort] = useKept<SortOrder>('home.recentSort', 'newest')
  // The gear under the tabs opens sort | search (select is always beside it); each of the two tabs has its own.
  const [listenTools, setListenTools] = useKept('home.listenTools', false)
  // Only the lessons marked as favourite (a star in the tools of each tab).
  const [listenFav, setListenFav] = useKept('home.listenFav', false)
  const [recentFav, setRecentFav] = useKept('home.recentFav', false)
  // Only the lessons listened to halfway (there is a place to continue from).
  const [listenHalf, setListenHalf] = useKept('home.listenHalf', false)
  const [recentHalf, setRecentHalf] = useKept('home.recentHalf', false)
  const [recentTools, setRecentTools] = useKept('home.recentTools', false)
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
    const lock = defs.find((d) => d.name === name)?.lock
    if (!lock || !checkPassword(lock, password)) {
      setPasswordError(true)
      return
    }
    const next = new Set(unlocked).add(name)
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
        favorite={favorites.lessons.includes(l.id)}
        onFavorite={() => changeFavorites(toggleLesson(favorites, l.id))}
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
      {catalog && !catalog.error && levels.length === 0 && (
        <p className="muted">
          {listenHalf
            ? 'Không có bài nào đang nghe dở khớp với bộ lọc.'
            : listenFav
            ? 'Chưa có bài yêu thích nào khớp. Bấm ngôi sao nhỏ ở đầu tên bài để đánh dấu.'
            : query.trim()
              ? `Không tìm thấy bài nào với "${query.trim()}".`
              : 'Chưa có bài có sẵn.'}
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
  const listenSearch = searchUi(listenOpen, query, setListenOpen, setQuery)
  const recentSearch = searchUi(recentOpen, recentQuery, setRecentOpen, setRecentQuery)
  const recent = recentLessons<StaticLesson | MediaLesson>([...openLessons(catalog?.lessons ?? [], defs, unlocked), ...userLessons], progress.listens, recentSort)
  const shownRecent = recent.filter((l) => matchesQuery(recentQuery, l.title) && (!recentFav || favorites.lessons.includes(l.id)) && (!recentHalf || isHalfway(l.id)))
  // The Nghe tab and the Gần đây tab each have their own selection, like their own search.
  const listenSelect = selectUi(listenable, selecting, setSelecting, selected, setSelected, onListenMany)
  const recentSelect = selectUi(shownRecent, recentSelecting, setRecentSelecting, recentSelected, setRecentSelected, onListenMany)


  return (
    <div className="stack">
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
            {tab === 'listen' && ((!dictation && activeFolder) || listenable.length > 1 || canSearch || listenFav || listenHalf) && (
              <div className="home-tools">
              <div className="row tools-row">
                {!dictation && activeFolder && (
                  <button className="btn chip" aria-label={`Thư mục ${activeFolder}, quay lại Menu`} title={`Quay lại Menu (${activeFolder})`} onClick={() => closeFolder()}>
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
            {catalog === null && <p className="status">Đang tải…</p>}
            {catalog && folders.length === 0 && <p className="muted">Chưa có thư mục nào.</p>}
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
                      aria-label={`${favorites.folders.includes(f.name) ? 'Bỏ yêu thích' : 'Yêu thích'}: ${f.name}`}
                      title={favorites.folders.includes(f.name) ? 'Bỏ yêu thích' : 'Yêu thích (lên đầu danh sách)'}
                      onClick={() => changeFavorites(toggleFolder(favorites, f.name))}
                    >
                      <FavoriteIcon size={18} filled={favorites.folders.includes(f.name)} />
                    </button>
                    <button
                      className="folder-btn"
                      aria-label={`${f.name}, ${f.count} bài${f.hidden ? ', đang ẩn với người học' : ''}${f.locked ? (closed ? ', có mật khẩu' : ', đã mở khóa') : ''}`}
                      aria-expanded={closed ? asking === f.name : undefined}
                      onClick={() => pickFolder(f.name)}
                    >
                      <span className="folder-name">{f.name}</span>
                      <span className="muted">{f.count} bài</span>
                      {f.locked && !onSetFolderPassword && (closed ? <LockIcon /> : <UnlockIcon />)}
                    </button>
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
                          aria-label={`Mật khẩu thư mục ${f.name}`}
                          placeholder="Mật khẩu"
                        />
                        <button className="btn primary icon" type="submit" aria-label="Mở thư mục" title="Mở thư mục">
                          <CheckIcon />
                        </button>
                        {passwordError && (
                          <p className="err" role="alert">
                            Sai mật khẩu.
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

        {tab === 'recent' && (
          <>
            {(canSearch || recent.length > 1 || recentFav || recentHalf) && (
              <div className="home-tools">
              <div className="row tools-row">
                {recent.length > 1 && recentSelect.button}
                <ToolsButton open={recentTools} active={recentSort === 'oldest' || recentFav || recentHalf} onClick={() => setRecentTools(!recentTools)} />
                {recentTools && <FavoriteFilter on={recentFav} onClick={() => setRecentFav(!recentFav)} />}
                {recentTools && <HalfwayFilter on={recentHalf} onClick={() => setRecentHalf(!recentHalf)} />}
                {recentTools && recent.length > 1 && <SortButton order={recentSort} pressed={recentSort === 'oldest'} onClick={() => setRecentSort(recentSort === 'newest' ? 'oldest' : 'newest')} />}
                {recentTools && canSearch && recentSearch.button}
              </div>
              {canSearch && recentOpen && recentSearch.bar}
              </div>
            )}
            {recent.length === 0 && <p className="muted">Bạn chưa nghe bài nào. Chọn một bài ở tab "Nghe" để bắt đầu.</p>}
            {recent.length > 0 && shownRecent.length === 0 && (
              <p className="muted">{recentHalf ? 'Không có bài nào đang nghe dở trong danh sách này.' : recentFav ? 'Chưa có bài yêu thích nào khớp trong danh sách này.' : `Không tìm thấy bài nào với "${recentQuery.trim()}".`}</p>
            )}
            {shownRecent.map((l) => (
              <ListenCard
                key={l.id}
                lesson={l}
                info={listenInfo(l.id)}
                mine={l.kind === 'media'}
                onListen={() => onListen(l)}
                onVocab={() => onVocab(l)}
                onDictate={() => onDictate(l)}
                dictated={resumeDictation(dictations, l.id, l.sentences.length)}
                selecting={recentSelecting}
                selected={recentSelected.has(l.id)}
                onToggle={() => toggleIn(setRecentSelected, l.id)}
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

      {tab === 'recent' ? recentSelect.bar : listenSelect.bar}
    </div>
  )
}

/** The gear that opens or closes the sort and search tools (select stays next to it); marked while a sort is on but folded away. */
function ToolsButton({ open, active, onClick }: { open: boolean; active: boolean; onClick: () => void }) {
  return (
    <button
      className={`btn chip icon-chip${active && !open ? ' tools-on' : ''}`}
      aria-pressed={open}
      aria-expanded={open}
      aria-label={open ? 'Đóng sắp xếp và tìm' : 'Sắp xếp và tìm bài'}
      title={open ? 'Đóng' : 'Sắp xếp, tìm bài'}
      onClick={onClick}
    >
      <SettingsIcon />
    </button>
  )
}

/** Show only the favourite lessons (the star in the tools). */
function FavoriteFilter({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button
      className="btn chip icon-chip"
      aria-pressed={on}
      aria-label={on ? 'Đang chỉ hiện bài yêu thích, bấm để hiện tất cả' : 'Chỉ hiện bài yêu thích'}
      title={on ? 'Hiện tất cả bài' : 'Chỉ hiện bài yêu thích'}
      onClick={onClick}
    >
      <FavoriteIcon filled={on} />
    </button>
  )
}

/** Show only the lessons listened to halfway (the half-filled circle in the tools). */
function HalfwayFilter({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button
      className="btn chip icon-chip"
      aria-pressed={on}
      aria-label={on ? 'Đang chỉ hiện bài nghe dở, bấm để hiện tất cả' : 'Chỉ hiện bài đang nghe dở'}
      title={on ? 'Hiện tất cả bài' : 'Chỉ hiện bài đang nghe dở'}
      onClick={onClick}
    >
      <InProgressIcon />
    </button>
  )
}

/** The sort button: pressed while a sort is on; its label says what it does now. */
function SortButton({ order, pressed = order !== null, onClick }: { order: SortOrder | null; pressed?: boolean; onClick: () => void }) {
  const now = order === 'newest' ? 'Bài cuối lên đầu' : order === 'oldest' ? 'Bài đầu lên đầu' : 'Thứ tự mặc định'
  return (
    <button className="btn chip icon-chip" aria-pressed={pressed} aria-label={`Sắp xếp: ${now}`} title={`Sắp xếp: ${now} (bấm để đổi)`} onClick={onClick}>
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
) {
  const chosen = items.filter((l) => selected.has(l.id))
  const allChosen = items.length > 0 && chosen.length === items.length
  return {
    button: (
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
    ),
    bar: selecting && (
      <div className="select-bar" role="group" aria-label="Chọn bài để nghe liền">
        <span>
          {chosen.length}/{items.length}
        </span>
        <button
          className="btn icon"
          aria-label={allChosen ? 'Bỏ chọn hết' : 'Chọn tất cả'}
          title={allChosen ? 'Bỏ chọn hết' : 'Chọn tất cả'}
          aria-pressed={allChosen}
          onClick={() => setSelected(allChosen ? new Set() : new Set(items.map((l) => l.id)))}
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
    ),
  }
}

/** The magnifier button and the search bar of one tab; closing the bar clears its text. */
function searchUi(open: boolean, query: string, setOpen: (open: boolean) => void, setQuery: (query: string) => void) {
  return {
    button: (
      <button
        className="btn chip icon-chip"
        aria-pressed={open}
        aria-expanded={open}
        aria-label={open ? 'Đóng ô tìm bài' : 'Tìm bài'}
        title={open ? 'Đóng ô tìm' : 'Tìm bài'}
        onClick={() => {
          setOpen(!open)
          setQuery('')
        }}
      >
        <SearchIcon />
      </button>
    ),
    bar: <SearchBox value={query} onChange={setQuery} label="Tìm bài" placeholder="Tìm bài…" />,
  }
}

/** A small search field with a magnifier and a clear button. */
function SearchBox({ value, onChange, label, placeholder }: { value: string; onChange: (v: string) => void; label: string; placeholder: string }) {
  return (
    <div className="searchbox">
      <SearchIcon size={18} />
      <input type="search" autoFocus value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} placeholder={placeholder} autoComplete="off" spellCheck={false} />
      {value !== '' && (
        <button type="button" className="fav-mini" aria-label="Xóa ô tìm" title="Xóa ô tìm" onClick={() => onChange('')}>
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
  onEdit,
  onDelete,
  favorite = false,
  onFavorite,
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
  onEdit?: () => void
  onDelete?: () => void
  favorite?: boolean
  onFavorite?: () => void
}) {
  const heard = info !== undefined && info.count > 0
  const vocab = l.vocab ?? []
  const reference = l.kind === 'static' ? referenceOf(l.source) : null
  const [noteOpen, setNoteOpen] = useState(false)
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
    <>
    <div className={`card lesson stacked${heard ? ' done' : ''}`}>
        <div className="title-row">
          {onFavorite && (
            <button
              className="fav-mini"
              aria-pressed={favorite}
              aria-label={`${favorite ? 'Bỏ yêu thích' : 'Yêu thích'}: ${l.title}`}
              title={favorite ? 'Bỏ yêu thích' : 'Yêu thích (lên đầu danh sách)'}
              onClick={onFavorite}
            >
              <FavoriteIcon size={16} filled={favorite} />
            </button>
          )}
          <h3>{l.title}</h3>
        </div>
      <div className="lesson-foot">
      <div>
        <span className="muted">
          {l.sentences.length} câu · {formatDuration(l.duration)}{' '}
        </span>
        {reference?.kind === 'link' && (
          <a
            className="ref-btn"
            href={reference.value}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Nguồn tham khảo: ${l.title}`}
            title="Nguồn tham khảo (mở link)"
          >
            <LinkIcon size={15} />
          </a>
        )}
        {reference?.kind === 'note' && (
          <button
            className="ref-btn"
            aria-expanded={noteOpen}
            aria-label={`Nguồn tham khảo: ${l.title}`}
            title="Nguồn tham khảo"
            onClick={() => setNoteOpen((o) => !o)}
          >
            <InfoIcon size={15} />
          </button>
        )}
        {reference?.kind === 'note' && noteOpen && <p className="ref-note">{reference.value}</p>}
        {mine && <span className="tag">File của bạn</span>}
        {info?.position !== undefined && l.duration > 0 && (
          <div
            className="resume-bar"
            role="progressbar"
            aria-label={`Đã nghe đến ${formatDuration(info.position)} trên ${formatDuration(l.duration)}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(Math.min(1, info.position / l.duration) * 100)}
            title={`Dừng ở ${formatDuration(info.position)} / ${formatDuration(l.duration)}`}
          >
            <i style={{ width: `${Math.max(3, Math.min(100, (info.position / l.duration) * 100))}%` }} />
          </div>
        )}
        {dictated && (
          <span className="muted resume-at" title={`Đang chép dở: câu ${dictated.next + 1}`}>
            {' '}
            <PencilIcon size={14} /> {dictated.next}/{l.sentences.length}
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
        {vocab.length > 0 && onVocab && (
          <button
            className="btn icon"
            aria-label={`Từ vựng (${vocab.length} từ): ${l.title}`}
            title={`Từ vựng (${vocab.length})`}
            onClick={onVocab}
          >
            <BookIcon />
          </button>
        )}
        {onDictate && (
          <button
            className="btn icon"
            aria-label={`${dictated ? 'Chép tiếp' : 'Chép chính tả'}: ${l.title}`}
            title={dictated ? `Chép tiếp (câu ${dictated.next + 1})` : 'Chép chính tả'}
            onClick={onDictate}
          >
            <PencilIcon />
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
  return id === 'recent' ? <HistoryIcon /> : id === 'menu' ? <MenuIcon /> : <HeadphonesIcon />
}
