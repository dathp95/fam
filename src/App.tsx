import { useCallback, useEffect, useRef, useState } from 'react'
import { About } from './components/About.tsx'
import { CelebrationToast } from './components/Celebration.tsx'
import { Donate } from './components/Donate.tsx'
import { Home } from './components/Home.tsx'
import { Vocab } from './components/Vocab.tsx'
import { Listen } from './components/Listen.tsx'
import { NewLesson } from './components/NewLesson.tsx'
import { Practice } from './components/Practice.tsx'
import { Result } from './components/Result.tsx'
import { Review } from './components/Review.tsx'
import { Streak } from './components/Streak.tsx'
import { SiteFooter } from './components/SiteFooter.tsx'
import { TopBar } from './components/TopBar.tsx'
import { useTheme } from './hooks/useTheme.ts'
import { deleteCatalogLesson, setFolderHidden, setFolderPassword, swapFolders } from './lib/adminPublish.ts'
import { cleanFolderName } from './lib/folders.ts'
import { assetUrl, loadCatalog, type LoadedCatalog } from './lib/catalog.ts'
import { buildCelebration, type Celebration } from './lib/celebrate.ts'
import { dictationXp, forgetDictation, loadDictations, recordDictation, resumeDictation, saveDictations, type Dictations } from './lib/dictate.ts'
import { averageScore } from './lib/diff.ts'
import { SHADOW_XP } from './lib/shadow.ts'
import { defaultTab, type HomeTab } from './lib/homeTabs.ts'
import { draftFromStaticLesson } from './lib/editStatic.ts'
import { DICTATION_ENABLED, hasAdminAccess, hasAdminParam, isSourcePickerVisible } from './lib/features.ts'
import { ALL_TILES, bonusPictureId, isBonusLesson, revealedTiles } from './lib/pictures.ts'
import {
  advancePicture,
  albumPictures,
  ensureActivePicture,
  LISTEN_XP,
  loadProgress,
  recordAnswer,
  recordAttempt,
  recordDictationDone,
  recordLessonDone,
  recordListen,
  recordPosition,
  resumePosition,
  recordPicturePass,
  saveProgress,
  type PictureOutcome,
  type Progress,
} from './lib/progress.ts'
import { deleteLesson, getMedia, listLessons, requestPersistence, saveLesson } from './lib/storage.ts'
import type { Draft, Lesson, MediaLesson, PlaybackSource, StaticLesson } from './lib/types.ts'

type View =
  | { name: 'home' }
  | { name: 'new' }
  | { name: 'about' }
  | { name: 'streak' }
  | { name: 'vocab'; lesson: StaticLesson | MediaLesson }
  | { name: 'donate'; from: 'home' | 'about' }
  | { name: 'review'; draft: Draft }
  | { name: 'listen'; queue: (StaticLesson | MediaLesson)[]; index: number; source: PlaybackSource; startAt: number }
  | {
      name: 'practice'
      lesson: Lesson
      source: PlaybackSource
      run: number
      /** Dictation started from the listening list: no picture, XP for the whole lesson, can be continued. */
      plain?: boolean
      resume?: { next: number; scores: number[] } | null
    }
  | {
      name: 'result'
      lesson: Lesson
      source: PlaybackSource
      run: number
      scores: number[]
      gained: number
      outcome: PictureOutcome | null
      plain?: boolean
    }

export default function App() {
  const { theme, toggle } = useTheme()
  const [progress, setProgress] = useState<Progress>(loadProgress)
  const [saved, setSaved] = useState<MediaLesson[]>([])
  const [catalog, setCatalog] = useState<LoadedCatalog | null>(null)
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const [view, setView] = useState<View>({ name: 'home' })
  const [dictations, setDictations] = useState<Dictations>(loadDictations)
  const [homeTab, setHomeTab] = useState<HomeTab>(defaultTab(DICTATION_ENABLED))
  // The folder open in the listening list, kept while a lesson is open so "back" returns to it.
  const [homeFolder, setHomeFolder] = useState<string | null>(null)
  const [celebration, setCelebration] = useState<Celebration | null>(null)
  const dismissCelebration = useCallback(() => setCelebration(null), [])
  // The latest progress, for handlers that run from effects (a finished listen).
  const progressRef = useRef(progress)
  useEffect(() => {
    progressRef.current = progress
  })

  const refresh = useCallback(async () => {
    try {
      setSaved(await listLessons())
    } catch {
      setMessage('Không đọc được các bài đã lưu (trình duyệt có thể đang chặn lưu trữ).')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
    requestPersistence()
  }, [refresh])

  useEffect(() => {
    let cancelled = false
    void loadCatalog().then((c) => {
      if (cancelled) return
      for (const w of c.warnings) console.warn(`[catalog] ${w}`)
      setCatalog(c)
      // Make sure there is a covered picture to show on Home.
      setProgress((p) => ensureActivePicture(p, c.pictures))
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    saveProgress(progress)
  }, [progress])
  useEffect(() => {
    saveDictations(dictations)
  }, [dictations])

  // A new screen always starts at the top (iOS may leave the page scrolled after the keyboard closes).
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [view.name])

  const goHome = () => setView({ name: 'home' })

  /** Resolve where audio comes from: nothing (TTS), a URL (static) or a stored Blob (media). */
  async function loadSource(lesson: Lesson): Promise<PlaybackSource | undefined> {
    switch (lesson.kind) {
      case 'tts':
        return null
      case 'static':
        return assetUrl(lesson.audioUrl)
      case 'media':
        try {
          const blob = await getMedia(lesson.id)
          if (!blob) {
            setMessage('Không tìm thấy file audio của bài này.')
            return undefined
          }
          return blob
        } catch {
          setMessage('Không mở được file audio của bài này.')
          return undefined
        }
    }
  }

  /** A finished picture is replaced by a new, covered one as soon as another lesson starts. */
  function beginAttempt(lesson: Lesson) {
    if (catalog && !isBonusLesson(lesson.id)) setProgress((p) => advancePicture(p, catalog.pictures))
  }

  async function start(lesson: Lesson) {
    if (!DICTATION_ENABLED) return // dictation is hidden: there is no way into Practice
    setMessage('')
    const source = await loadSource(lesson)
    if (source === undefined) return
    beginAttempt(lesson)
    setView({ name: 'practice', lesson, source, run: 0 })
  }

  /** Dictation from the listening list: continues where an unfinished one stopped. */
  async function dictate(lesson: StaticLesson | MediaLesson) {
    setMessage('')
    const source = await loadSource(lesson)
    if (source === undefined) return
    setView({ name: 'practice', lesson, source, run: 0, plain: true, resume: resumeDictation(dictations, lesson.id, lesson.sentences.length) })
  }

  /** Listening: open the player for a lesson. */
  async function listen(lessons: (StaticLesson | MediaLesson)[]) {
    if (lessons.length === 0) return
    setMessage('')
    const source = await loadSource(lessons[0])
    if (source === undefined) return
    // A single lesson continues where it stopped; a list starts each lesson from the beginning.
    const startAt = lessons.length === 1 ? resumePosition(progress, lessons[0].id) : 0
    setView({ name: 'listen', queue: lessons, index: 0, source, startAt })
  }

  async function edit(lesson: MediaLesson) {
    setMessage('')
    const media = await loadSource(lesson)
    if (!(media instanceof Blob)) return
    setView({
      name: 'review',
      draft: {
        id: lesson.id,
        title: lesson.title,
        langId: lesson.langId,
        createdAt: lesson.createdAt,
        media,
        duration: lesson.duration,
        sentences: lesson.sentences,
        timing: 'saved',
        fileName: lesson.fileName,
        vocab: lesson.vocab,
      },
    })
  }

  /** Admin only (dev + ?admin=khóa): open a catalog lesson in the Review screen. */
  async function editStatic(lesson: StaticLesson) {
    setMessage('')
    try {
      const res = await fetch(assetUrl(lesson.audioUrl))
      if (!res.ok) throw new Error(String(res.status))
      setView({ name: 'review', draft: draftFromStaticLesson(lesson, await res.blob()) })
    } catch {
      setMessage('Không tải được file audio của bài này để chỉnh sửa.')
    }
  }

  /** Admin only (dev + ?admin=khóa): remove a catalog lesson (after a confirmation), then reload the catalog. */
  async function deleteStatic(lesson: StaticLesson) {
    if (!window.confirm(`Xóa bài "${lesson.title}" khỏi danh mục?
File audio được chuyển vào inbox/lessons/done/, file của thư mục được sao lưu thành .bak.`)) return
    setMessage('')
    const r = await deleteCatalogLesson(lesson.id)
    if (!r.ok) {
      setMessage(r.error)
      return
    }
    const c = await loadCatalog()
    setCatalog(c)
  }

  /** Admin only: add a folder (and its password, when given) to index.json, then reload the catalog. Returns an error message or null. */
  async function createFolder(name: string, password: string): Promise<string | null> {
    const clean = cleanFolderName(name)
    if (!clean) return 'Tên thư mục phải từ 1 đến 30 ký tự.'
    const r = await setFolderPassword(clean, password === '' ? null : password)
    if (!r.ok) return r.error
    setCatalog(await loadCatalog())
    return null
  }

  /** Admin only: swap the places of two folders, then reload the catalog. Returns an error message or null. */
  async function swapFolderPlaces(name: string, other: string): Promise<string | null> {
    const r = await swapFolders(name, other)
    if (!r.ok) return r.error
    setCatalog(await loadCatalog())
    return null
  }

  /** Admin only: hide or show a folder on the website, then reload the catalog. Returns an error message or null. */
  async function changeFolderHidden(name: string, hidden: boolean): Promise<string | null> {
    const r = await setFolderHidden(name, hidden)
    if (!r.ok) return r.error
    setCatalog(await loadCatalog())
    return null
  }

  /** Admin only: set or remove the password of a folder, then reload the catalog. Returns an error message or null. */
  async function changeFolderPassword(name: string, password: string | null): Promise<string | null> {
    const r = await setFolderPassword(name, password)
    if (!r.ok) return r.error
    setCatalog(await loadCatalog())
    return null
  }

  async function remove(lesson: MediaLesson) {
    if (!window.confirm(`Xóa bài "${lesson.title}"?`)) return
    try {
      await deleteLesson(lesson.id)
      await refresh()
    } catch {
      setMessage('Không xóa được bài học.')
    }
  }

  async function saveDraft(lesson: MediaLesson, media: Blob) {
    await saveLesson(lesson, media)
    await refresh()
    goHome()
  }

  function onAnswered(xp: number) {
    setProgress((p) => recordAnswer(p, xp))
  }

  /**
   * Remember the score and, unless this was the bonus lesson, let a pass (average ≥ PASS_SCORE)
   * open the next tile of the current picture.
   */
  function finishLesson(lesson: Lesson, scores: number[]): PictureOutcome | null {
    const avg = averageScore(scores)
    let next = recordLessonDone(recordAttempt(progress, lesson.id, avg), lesson.id, avg)
    let outcome: PictureOutcome | null = null
    if (catalog && !isBonusLesson(lesson.id)) {
      const pass = recordPicturePass(next, catalog.pictures, avg)
      next = pass.progress
      outcome = pass.outcome
    }
    setProgress(next)
    return outcome
  }

  // The practice screen is full-height and has its own header, so it is rendered outside .wrap.
  if (view.name === 'practice' && view.plain) {
    // Dictation from the listening list: no picture; XP for the whole lesson; saved after each sentence.
    const lesson = view.lesson
    return (
      <Practice
        key={view.run}
        lesson={lesson}
        source={view.source}
        progress={progress}
        picture={null}
        plain
        startAt={view.resume?.next ?? 0}
        startScores={view.resume?.scores ?? []}
        onAnswered={() => {}}
        onSave={(scores) => setDictations((d) => recordDictation(d, lesson.id, scores))}
        onRestart={
          view.resume
            ? () => {
                setDictations((d) => forgetDictation(d, lesson.id))
                setView({ ...view, run: view.run + 1, resume: null })
              }
            : undefined
        }
        onQuit={goHome}
        onFinish={(scores) => {
          const avg = averageScore(scores)
          const gained = dictationXp(avg)
          setProgress((p) => recordDictationDone(p, lesson.id, avg, gained, scores.length))
          setDictations((d) => forgetDictation(d, lesson.id))
          setView({ ...view, name: 'result', scores, gained, outcome: null })
        }}
      />
    )
  }
  if (view.name === 'practice') {
    // The picture as it is BEFORE this attempt: tiles only open when the lesson ends. A bonus lesson
    // shows its own (finished) picture, whichever one is being uncovered now.
    const bonusId = bonusPictureId(view.lesson.id)
    const active = bonusId
      ? catalog?.pictures.find((p) => p.id === bonusId)
      : progress.picture
        ? catalog?.pictures.find((p) => p.id === progress.picture?.id)
        : undefined
    return (
      <Practice
        key={view.run}
        lesson={view.lesson}
        source={view.source}
        progress={progress}
        picture={active ?? null}
        revealed={bonusId ? ALL_TILES : revealedTiles(progress.picture)}
        onAnswered={onAnswered}
        onQuit={goHome}
        onFinish={(scores, gained) => {
          // Even if the picture bookkeeping fails, still show the result screen.
          let outcome: PictureOutcome | null = null
          try {
            outcome = finishLesson(view.lesson, scores)
          } catch (e) {
            console.error('Could not record the finished lesson:', e)
          }
          setView({ ...view, name: 'result', scores, gained, outcome })
        }}
      />
    )
  }

  return (
    <div className="wrap">
      {/* While listening the whole screen is for the lesson: no logo, level or streak on top. */}
      {view.name !== 'listen' && (
        <TopBar progress={progress} theme={theme} onToggleTheme={toggle} onHome={goHome} onStreak={() => setView({ name: 'streak' })} />
      )}
      {view.name === 'home' && (
        <Home
          progress={progress}
          dictation={DICTATION_ENABLED}
          userLessons={saved}
          showSources={isSourcePickerVisible(window.location.search)}
          catalog={catalog}
          loading={loading}
          message={message}
          onStart={start}
          onDictate={(lesson) => void dictate(lesson)}
          dictations={dictations}
          onListen={(lesson) => void listen([lesson])}
          onListenMany={(lessons) => void listen(lessons)}
          onVocab={(lesson) => setView({ name: 'vocab', lesson })}
          onEdit={edit}
          onEditStatic={import.meta.env.DEV && hasAdminAccess(window.location.search) ? editStatic : undefined}
          onDeleteStatic={import.meta.env.DEV && hasAdminParam(window.location.search) ? deleteStatic : undefined}
          onCreateFolder={import.meta.env.DEV && hasAdminAccess(window.location.search) ? createFolder : undefined}
          onSetFolderPassword={import.meta.env.DEV && hasAdminAccess(window.location.search) ? changeFolderPassword : undefined}
          onSetFolderHidden={import.meta.env.DEV && hasAdminAccess(window.location.search) ? changeFolderHidden : undefined}
          onSwapFolders={import.meta.env.DEV && hasAdminAccess(window.location.search) ? swapFolderPlaces : undefined}
          onDelete={remove}
          onNew={() => setView({ name: 'new' })}
          album={albumPictures(progress, catalog?.pictures ?? [])}
          tab={homeTab}
          onTab={setHomeTab}
          folder={homeFolder}
          onFolder={setHomeFolder}
        />
      )}
      {view.name === 'vocab' && <Vocab lesson={view.lesson} onBack={goHome} onListen={() => void listen([view.lesson])} />}
      {view.name === 'listen' && (
        <Listen
          key={view.queue.map((l) => l.id).join('|')}
          queue={view.queue}
          index={view.index}
          source={view.source}
          startAt={view.startAt}
          resolveSource={loadSource}
          onFinished={(id, shadowed) => {
            const before = progressRef.current
            const after = recordListen(before, id, new Date(), shadowed ? SHADOW_XP : LISTEN_XP)
            setProgress(after)
            setCelebration(buildCelebration(before, after, id, Date.now(), Math.random()))
          }}
          onPosition={(id, seconds) => setProgress((p) => recordPosition(p, id, seconds))}
          onBack={goHome}
          theme={theme}
          onToggleTheme={toggle}
          celebrating={celebration !== null}
        />
      )}
      {view.name === 'streak' && <Streak progress={progress} onBack={goHome} />}
      {view.name === 'about' && (
        <About
          onBack={goHome}
          onDonate={() => setView({ name: 'donate', from: 'about' })}
          progress={progress}
          onImportProgress={(p) => {
            saveProgress(p)
            setProgress(p)
          }}
        />
      )}
      {view.name === 'donate' && (
        <Donate onBack={() => (view.from === 'about' ? setView({ name: 'about' }) : goHome())} />
      )}
      {view.name === 'new' && (
        <NewLesson onCancel={goHome} onAnalyzed={(draft) => setView({ name: 'review', draft })} />
      )}
      {view.name === 'review' && <Review draft={view.draft} onSave={saveDraft} onCancel={goHome} catalogLessons={catalog?.lessons ?? []} catalogFolders={catalog?.folders ?? []} onPublished={() => void loadCatalog().then(setCatalog)} />}
      {view.name === 'result' && (
        <Result
          scores={view.scores}
          gained={view.gained}
          outcome={view.outcome}
          onAgain={() => {
            if (!view.plain) beginAttempt(view.lesson)
            setView({ name: 'practice', lesson: view.lesson, source: view.source, run: view.run + 1, plain: view.plain })
          }}
          onHome={goHome}
        />
      )}
      {celebration && <CelebrationToast key={celebration.id} data={celebration} onDone={dismissCelebration} />}
      {/* The footer would sit below the control bar and push it up at the end of the list. */}
      {view.name !== 'listen' && (
        <SiteFooter
          onAbout={() => setView({ name: 'about' })}
          onDonate={() => setView({ name: 'donate', from: view.name === 'about' ? 'about' : 'home' })}
        />
      )}
    </div>
  )
}
