import { useRef, useState } from 'react'
import { useSegmentPlayer } from '../hooks/useSegmentPlayer.ts'
import { formatVocab, parseVocabText } from '../lib/vocab.ts'
import { cleanFolderName, listFolders, type FolderDef } from '../lib/folders.ts'
import { publishLesson, setFolderPassword, uploadLessonAudio } from '../lib/adminPublish.ts'
import { buildStaticLesson, downloadJson, slugFromPath, typingSlug } from '../lib/export.ts'
import { hasAdminAccess, hasAdminParam } from '../lib/features.ts'
import { getLanguage } from '../lib/languages.ts'
import { mergeSentences, splitSentenceAt } from '../lib/segment.ts'
import { applySubtitleLines, countSubs, subLabel, SUB_LANGUAGES, withSub } from '../lib/subtitles.ts'
import { LEVELS, type Draft, type MediaLesson, type StaticLesson, type TimedSentence } from '../lib/types.ts'

interface Props {
  draft: Draft
  onSave: (lesson: MediaLesson, media: Blob) => Promise<void>
  onCancel: () => void
  /** Built-in lessons of the loaded catalog (for the automatic order). */
  catalogLessons: StaticLesson[]
  /** Folders named in the catalog (admin: suggestions and password state). */
  catalogFolders?: FolderDef[]
  /** Admin: called after a lesson went into the catalog, so the app reloads it (the next edit shows the new data). */
  onPublished?: () => void
}

const TIMING_NOTE: Record<Draft['timing'], string> = {
  snapped: 'Thời điểm đã được căn theo các quãng im lặng. Hãy nghe thử và chỉnh lại nếu lệch.',
  estimated:
    'Không phát hiện được quãng im lặng, nên thời điểm chỉ ước lượng theo độ dài chữ. Hãy nghe thử và chỉnh lại.',
  saved: 'Chỉnh chữ và thời điểm của từng câu, rồi lưu lại.',
}

function problem(s: TimedSentence, duration: number, hasWords: boolean): string {
  if (!hasWords) return 'Câu này chưa có chữ.'
  if (s.start < 0 || s.end > duration + 0.01) return `Thời gian phải nằm trong 0–${duration.toFixed(1)} giây.`
  if (s.end <= s.start) return 'Thời điểm kết thúc phải sau thời điểm bắt đầu.'
  return ''
}

export function Review({ draft, onSave, onCancel, catalogLessons, catalogFolders = [], onPublished }: Props) {
  const [title, setTitle] = useState(draft.title)
  const [sentences, setSentences] = useState(draft.sentences)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [level, setLevel] = useState(draft.level ?? '')
  // Admin: the lesson id = the audio file name (without .mp3); editable, starts from the file name or the title.
  const [vocabText, setVocabText] = useState(() => formatVocab(draft.vocab ?? []))
  const [folder, setFolder] = useState(draft.folder ?? '')
  const [folderPassword, setFolderPasswordText] = useState('')
  const [removeLock, setRemoveLock] = useState(false)
  const [sourceUrl, setSourceUrl] = useState(draft.sourceUrl ?? '')
  const [lessonId, setLessonId] = useState(() => slugFromPath(draft.fileName ?? draft.title))
  const [exportError, setExportError] = useState('')
  const [exportNote, setExportNote] = useState('')
  const [canReplace, setCanReplace] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [subLang, setSubLang] = useState('vi')
  const [pasted, setPasted] = useState('')
  const [subNote, setSubNote] = useState<{ ok: boolean; text: string } | null>(null)
  const player = useSegmentPlayer(draft.media)
  const lang = getLanguage(draft.langId)

  const update = (i: number, patch: Partial<TimedSentence>) =>
    setSentences((list) => list.map((s, k) => (k === i ? { ...s, ...patch } : s)))

  const problems = sentences.map((s) =>
    problem(s, draft.duration, lang.tokenize(s.text).length > 0),
  )
  const invalid = problems.some(Boolean) || sentences.length === 0

  /** Admin: set (or clear) the subtitle of one sentence in the language being edited. */
  const updateSub = (i: number, text: string) =>
    setSentences((list) => list.map((s, k) => (k === i ? withSub(s, subLang, text) : s)))

  function applyPasted() {
    const result = applySubtitleLines(sentences, subLang, pasted)
    if (!result.ok) {
      setSubNote({
        ok: false,
        text: `Bạn dán ${result.lines} dòng nhưng bài có ${result.expected} câu. Mỗi câu cần đúng một dòng (dòng trống được bỏ qua).`,
      })
      return
    }
    setSentences(result.sentences)
    setSubNote({ ok: true, text: `Đã điền phụ đề ${subLabel(subLang)} cho ${result.sentences.length} câu.` })
    setPasted('')
  }

  function merge(i: number) {
    setSentences((list) => [
      ...list.slice(0, i),
      mergeSentences(list[i], list[i + 1]),
      ...list.slice(i + 2),
    ])
  }

  function split(i: number, caret: number) {
    const parts = splitSentenceAt(sentences[i], caret)
    if (!parts) return setError('Câu này quá ngắn để tách.')
    setError('')
    setSentences((list) => [...list.slice(0, i), ...parts, ...list.slice(i + 1)])
  }

  function remove(i: number) {
    setSentences((list) => list.filter((_, k) => k !== i))
  }

  function buildLesson() {
    const vocab = parseVocabText(vocabText)
    if (!vocab.ok) return { ok: false as const, error: vocab.error }
    return buildStaticLesson({
      title,
      langId: draft.langId,
      createdAt: draft.createdAt,
      duration: draft.duration,
      sentences,
      level,
      // Saved lessons do not remember the original file name; their title is the best stand-in.
      fileName: lessonId,
      sourceUrl,
      folder,
      vocab: vocab.value,
      existing: catalogLessons,
    })
  }

  function exportJson() {
    setExportError('')
    setExportNote('')
    setCanReplace(false)
    const result = buildLesson()
    if (!result.ok) return setExportError(result.error)
    downloadJson(`${result.value.id}.json`, result.value)
    setExportNote(
      `Đã tải ${result.value.id}.json. Đặt file audio vào public/${result.value.audioUrl} rồi dán nội dung vào mảng "lessons" của file thư mục tương ứng trong public/lessons/ (ví dụ a2.json).`,
    )
  }

  // Dev server only: `import.meta.env.DEV` is false in production builds, so this (and the whole
  // bridge client) is removed from the public bundle.
  const showPublish = import.meta.env.DEV && hasAdminAccess(window.location.search)
  // Folder passwords are for the master key only (the editor key adds and updates lessons).
  const canLock = import.meta.env.DEV && hasAdminParam(window.location.search)
  const folderSuggestions = showPublish ? listFolders(catalogLessons, catalogFolders, true).map((f) => f.name) : []
  const folderLocked = showPublish && catalogFolders.some((d) => d.lock !== undefined && d.name.toLowerCase() === folder.trim().toLowerCase())

  async function publishToCatalog(force: boolean) {
    if (!import.meta.env.DEV) return
    setExportError('')
    setExportNote('')
    setCanReplace(false)
    const built = buildLesson()
    if (!built.ok) return setExportError(built.error)
    const folderName = cleanFolderName(folder)
    const lockChange = !canLock ? undefined : folderPassword !== '' ? folderPassword : removeLock ? null : undefined
    if (lockChange !== undefined && !folderName) return setExportError('Nhập tên thư mục trước khi đặt hoặc bỏ mật khẩu.')
    setPublishing(true)
    // The folder password goes into index.json first (a soft lock; see README).
    if (lockChange !== undefined && folderName) {
      const lock = await setFolderPassword(folderName, lockChange)
      if (!lock.ok) {
        setPublishing(false)
        return setExportError(lock.error)
      }
      setFolderPasswordText('')
      setRemoveLock(false)
    }
    // A lesson already in the catalog has its audio in public/; any other one brings its audio from the browser.
    if (!catalogLessons.some((l) => l.id === built.value.id)) {
      const up = await uploadLessonAudio(built.value.id, draft.media)
      if (!up.ok) {
        setPublishing(false)
        return setExportError(up.error)
      }
    }
    const result = await publishLesson(built.value, force)
    setPublishing(false)
    if (result.ok) {
      setExportNote(`Đã đưa bài ${result.id} vào danh mục (public/lessons/, file của thư mục bài). Quay lại danh sách để thấy bài.`)
      onPublished?.()
    } else {
      setExportError(result.error)
      setCanReplace(result.exists)
    }
  }

  async function save() {
    setSaving(true)
    setError('')
    player.stop()
    const vocab = parseVocabText(vocabText)
    if (!vocab.ok) {
      setSaving(false)
      return setError(vocab.error)
    }
    const lesson: MediaLesson = {
      id: draft.id,
      kind: 'media',
      title: title.trim() || 'Bài chưa đặt tên',
      langId: draft.langId,
      createdAt: draft.createdAt,
      duration: draft.duration,
      sentences: sentences.map((s) => ({ ...s, text: s.text.trim() })),
      ...(draft.fileName ? { fileName: draft.fileName } : {}),
      ...(vocab.value.length > 0 ? { vocab: vocab.value } : {}),
    }
    try {
      await onSave(lesson, draft.media)
    } catch {
      setError('Không lưu được bài học. Trình duyệt có thể đang chặn lưu trữ hoặc đã hết dung lượng.')
      setSaving(false)
    }
  }

  return (
    <div className="stack">
      <button className="btn link" onClick={onCancel}>
        ← Hủy
      </button>
      <h2>Xem lại các câu</h2>
      <p className="muted">
        {TIMING_NOTE[draft.timing]} Độ dài file: {draft.duration.toFixed(1)} giây.
      </p>
      <div className="card field">
        <label htmlFor="title">Tên bài</label>
        <input id="title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      {showPublish && (
        <section className="card publish" aria-labelledby="subs-title">
          <h3 id="subs-title">Phụ đề dịch</h3>
          <div className="form">
            <label>
              Ngôn ngữ đang sửa
              <select
                value={subLang}
                onChange={(e) => {
                  setSubLang(e.target.value)
                  setSubNote(null)
                }}
              >
                {SUB_LANGUAGES.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label} ({l.id})
                  </option>
                ))}
              </select>
            </label>
            <p className="muted wide">
              Đã có {countSubs(sentences, subLang)}/{sentences.length} câu. Gõ vào ô "Phụ đề" của từng câu bên dưới, hoặc dán cả bản dịch
              (mỗi câu một dòng, theo thứ tự) rồi bấm "Điền theo dòng". Tách câu sẽ xóa phụ đề của câu đó; gộp câu sẽ nối phụ đề lại.
            </p>
            <textarea
              className="wide"
              rows={4}
              aria-label="Dán bản dịch, mỗi câu một dòng"
              placeholder="Dán bản dịch, mỗi câu một dòng"
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
            />
            <div className="row wide">
              <button className="btn" onClick={applyPasted} disabled={pasted.trim() === ''}>
                Điền theo dòng
              </button>
            </div>
            {subNote && (
              <p className={subNote.ok ? 'status wide' : 'err wide'} role={subNote.ok ? 'status' : 'alert'}>
                {subNote.text}
              </p>
            )}
          </div>
        </section>
      )}
      {showPublish && (
        <section className="card publish" aria-labelledby="vocab-title">
          <h3 id="vocab-title">Từ vựng</h3>
          <div className="form">
            <p className="muted wide">
              Mỗi dòng một từ, dạng <b>từ - nghĩa</b>, hoặc dán từ bảng tính các cột <b>từ, phiên âm, nghĩa, câu ví dụ</b> (cách nhau bằng Tab; phiên âm và ví dụ không bắt buộc). Người học xem danh sách này trước khi nghe.
              {countVocab(vocabText) > 0 && ` Đang có ${countVocab(vocabText)} từ.`}
            </p>
            <textarea
              className="wide"
              rows={6}
              aria-label="Từ vựng, mỗi dòng một từ"
              placeholder={'hello - xin chào\nwelcome - chào mừng'}
              value={vocabText}
              onChange={(e) => setVocabText(e.target.value)}
            />
          </div>
        </section>
      )}
      <ol className="review-list">
        {sentences.map((s, i) => (
          <ReviewRow
            key={s.id}
            index={i}
            sentence={s}
            problem={problems[i]}
            isLast={i === sentences.length - 1}
            canRemove={sentences.length > 1}
            onChange={(patch) => update(i, patch)}
            subLang={showPublish ? subLang : undefined}
            onSub={(text) => updateSub(i, text)}
            onPlay={() => player.play(s.start, s.end)}
            onMerge={() => merge(i)}
            onSplit={(caret) => split(i, caret)}
            onRemove={() => remove(i)}
          />
        ))}
      </ol>
      <section className="card publish" aria-labelledby="classify-title">
        <h3 id="classify-title">Phân loại</h3>
        <div className="form">
          <label>
            Trình độ
            <select value={level} onChange={(e) => setLevel(e.target.value)}>
              <option value="">Chọn…</option>
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <div className="row wide">
            <button className="btn" onClick={exportJson}>
              Xuất bài (JSON)
            </button>
            {showPublish && (
              <button className="btn" onClick={() => void publishToCatalog(false)} disabled={publishing}>
                {publishing ? 'Đang đưa vào danh mục…' : 'Đưa vào danh mục'}
              </button>
            )}
            {showPublish && canReplace && (
              <button className="btn" onClick={() => void publishToCatalog(true)} disabled={publishing}>
                Thay bài cũ
              </button>
            )}
          </div>
          {showPublish && (
            <>
              <label className="wide">
                Thư mục
                <input
                  type="text"
                  list="folder-names"
                  value={folder}
                  onChange={(e) => setFolder(e.target.value)}
                  placeholder="Để trống = thư mục của trình độ (A1 đến C2)"
                  maxLength={30}
                />
                <datalist id="folder-names">
                  {folderSuggestions.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
                <span className="muted">Gõ tên thư mục mới hoặc chọn thư mục đã có. Hiện ở tab Thư mục.</span>
              </label>
              {canLock && (
              <label className="wide">
                Mật khẩu thư mục (tùy chọn)
                <input
                  type="text"
                  autoComplete="off"
                  value={folderPassword}
                  onChange={(e) => setFolderPasswordText(e.target.value)}
                  placeholder={folderLocked ? 'Thư mục đang có mật khẩu. Gõ mật khẩu mới để đổi' : 'Để trống = không đặt mật khẩu'}
                />
                <span className="muted">Khóa mềm: ẩn bài trong app cho tới khi nhập đúng; file bài vẫn công khai.</span>
              </label>
              )}
              {canLock && folderLocked && (
                <label className="wide check">
                  <input type="checkbox" checked={removeLock} onChange={(e) => setRemoveLock(e.target.checked)} /> Bỏ mật khẩu của thư mục này
                </label>
              )}
            </>
          )}
          {showPublish && (
            <label className="wide">
              Nguồn tham khảo (link hoặc chữ)
              <input
                type="text"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://… hoặc ghi chú (để trống = Voice of America)"
                spellCheck={false}
              />
              <span className="muted">Dán link video/bài gốc (người học bấm vào để mở) hoặc gõ chữ (người học bấm vào để đọc), tối đa 500 ký tự.</span>
            </label>
          )}
          {showPublish && (
            <label className="wide">
              Mã bài (tên file audio)
              <input
                type="text"
                value={lessonId}
                onChange={(e) => setLessonId(typingSlug(e.target.value))}
                onBlur={() => setLessonId((v) => slugFromPath(v))}
                spellCheck={false}
              />
              <span className="muted">
                Audio sẽ được lưu thành public/lessons/voa/{slugFromPath(lessonId) || '…'}.mp3. Chỉ dùng chữ thường, số và dấu gạch ngang.
              </span>
            </label>
          )}
          {exportError && (
            <p className="err wide" role="alert">
              {exportError}
            </p>
          )}
          {exportNote && (
            <p className="status wide" role="status">
              {exportNote}
            </p>
          )}
        </div>
      </section>
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
      <div className="row">
        <button className="btn primary" onClick={save} disabled={invalid || saving}>
          {saving ? 'Đang lưu…' : `Lưu bài (${sentences.length} câu)`}
        </button>
        <button className="btn" onClick={onCancel} disabled={saving}>
          Hủy
        </button>
        {invalid && !saving && <span className="status">Sửa các lỗi màu đỏ để lưu.</span>}
      </div>
    </div>
  )
}

interface RowProps {
  index: number
  sentence: TimedSentence
  problem: string
  isLast: boolean
  canRemove: boolean
  onChange: (patch: Partial<TimedSentence>) => void
  onPlay: () => void
  onMerge: () => void
  onSplit: (caret: number) => void
  onRemove: () => void
  /** Admin only: the subtitle language being edited (undefined hides the subtitle field). */
  subLang?: string
  onSub: (text: string) => void
}

function ReviewRow({ index, sentence: s, problem, isLast, canRemove, onChange, onPlay, onMerge, onSplit, onRemove, subLang, onSub }: RowProps) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const n = index + 1
  const time = (key: 'start' | 'end') => (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.valueAsNumber
    if (Number.isFinite(v)) onChange(key === 'start' ? { start: v } : { end: v })
  }
  return (
    <li className="card review-row">
      <div className="row between">
        <b>Câu {n}</b>
        <button className="btn" onClick={onPlay}>
          ▶ Nghe thử
        </button>
      </div>
      <textarea
        ref={ref}
        rows={2}
        aria-label={`Nội dung câu ${n}`}
        value={s.text}
        onChange={(e) => onChange({ text: e.target.value })}
      />
      {subLang && (
        <label className="sub-field">
          Phụ đề {subLabel(subLang)}
          <input
            type="text"
            lang={subLang}
            aria-label={`Phụ đề ${subLabel(subLang)} câu ${n}`}
            value={s.subs?.[subLang] ?? ''}
            onChange={(e) => onSub(e.target.value)}
          />
        </label>
      )}
      <div className="times">
        <label>
          Bắt đầu (giây)
          <input type="number" step="0.1" min="0" value={s.start} onChange={time('start')} />
        </label>
        <label>
          Kết thúc (giây)
          <input type="number" step="0.1" min="0" value={s.end} onChange={time('end')} />
        </label>
      </div>
      {problem && (
        <p className="err" role="alert">
          {problem}
        </p>
      )}
      <div className="row">
        <button className="btn" onClick={() => onSplit(ref.current?.selectionStart ?? 0)}>
          Tách tại con trỏ
        </button>
        <button className="btn" onClick={onMerge} disabled={isLast}>
          Gộp với câu sau
        </button>
        <button className="btn" onClick={onRemove} disabled={!canRemove}>
          Xóa câu
        </button>
      </div>
    </li>
  )
}

/** Number of non-empty lines of the vocabulary text (shown as a count while typing). */
const countVocab = (text: string): number => text.split(/\r?\n/).filter((l) => l.trim() !== '').length
