import { afterEach, describe, expect, it, vi } from 'vitest'
import { assetUrl, lessonAudioUrl, loadCatalog, loadLessons, parseLessonsFile, parseStaticLesson } from './catalog.ts'

/** Valid lesson fixture (test data only, not real content). */
const lesson = (over: Record<string, unknown> = {}) => ({
  id: 'test-l01',
  kind: 'static',
  title: 'Test lesson',
  langId: 'en',
  createdAt: 1,
  audioUrl: 'lessons/test/l01.mp3',
  duration: 10,
  sentences: [
    { id: 's1', text: 'Hello there.', start: 0, end: 4 },
    { id: 's2', text: 'How are you?', start: 4, end: 9.5 },
  ],
  level: 'A1',
  topic: 'Greetings', // legacy key: must be ignored
  source: { name: 'Test source', url: 'https://example.com/x', license: 'public domain' },
  seriesId: 'demo', // legacy key: must be ignored
  order: 1,
  ...over,
})

const catalog = (lessons: unknown[]) => ({ version: 1, lessons })

describe('parseLessonsFile', () => {
  it('accepts an empty lessons file', () => {
    expect(parseLessonsFile({ version: 1, lessons: [] })).toEqual({ lessons: [], warnings: [] })
  })

  it('ignores a legacy "series" key without a warning', () => {
    const r = parseLessonsFile({ version: 1, lessons: [lesson()], series: [{ id: 'old' }] })
    expect(r.lessons).toHaveLength(1)
    expect(r.warnings).toEqual([])
  })

  it('ignores a legacy "pictures" array: nothing leaks into the result and there is no warning', () => {
    const r = parseLessonsFile({ version: 1, lessons: [lesson()], pictures: [{ id: 'met-1', title: 'x' }] })
    expect(r).toEqual({ lessons: [expect.objectContaining({ id: 'test-l01' })], warnings: [] })
    expect('pictures' in r).toBe(false)
  })

  it('accepts valid lessons', () => {
    const r = parseLessonsFile(catalog([lesson(), lesson({ id: 'test-l02', order: undefined })]))
    expect(r.warnings).toEqual([])
    expect(r.lessons.map((l) => l.id)).toEqual(['test-l01', 'test-l02'])
    expect('seriesId' in r.lessons[0]).toBe(false)
    expect(r.lessons[1].order).toBeUndefined()
  })

  it('skips a lesson with a missing field and warns', () => {
    const { audioUrl: _omit, ...noAudio } = lesson()
    void _omit
    const r = parseLessonsFile(catalog([noAudio, lesson({ id: 'ok' })]))
    expect(r.lessons.map((l) => l.id)).toEqual(['ok'])
    expect(r.warnings).toHaveLength(1)
    expect(r.warnings[0]).toContain('#1')
    expect(r.warnings[0]).toContain('audioUrl')
  })

  it('skips lessons with wrong types', () => {
    const r = parseLessonsFile(
      catalog([
        lesson({ duration: '10' }),
        lesson({ level: 'D1' }),
        lesson({ order: 0 }),
        lesson({ order: 1.5 }),
        lesson({ sentences: 'nope' }),
        lesson({ sentences: [] }),
        lesson({ source: 'VOA' }),
        'not an object',
        null,
      ]),
    )
    expect(r.lessons).toEqual([])
    expect(r.warnings).toHaveLength(9)
  })

  it('skips lessons with bad sentence times', () => {
    const bad = (s: unknown) => parseLessonsFile(catalog([lesson({ sentences: [s] })])).lessons.length
    expect(bad({ id: 'a', text: 'x', start: 5, end: 5 })).toBe(0)
    expect(bad({ id: 'a', text: 'x', start: -1, end: 2 })).toBe(0)
    expect(bad({ id: 'a', text: 'x', start: 0, end: 11 })).toBe(0) // beyond duration 10
    expect(bad({ id: 'a', text: '  ', start: 0, end: 2 })).toBe(0)
    expect(bad({ id: 'a', text: 'x', start: '0', end: 2 })).toBe(0)
  })

  it('skips a duplicate lesson id and keeps the first', () => {
    const r = parseLessonsFile(catalog([lesson({ title: 'First' }), lesson({ title: 'Second' })]))
    expect(r.lessons).toHaveLength(1)
    expect(r.lessons[0].title).toBe('First')
    expect(r.warnings).toHaveLength(1)
    expect(r.warnings[0]).toContain('trùng id')
  })

  it('returns no lessons and a warning for malformed input', () => {
    for (const raw of [null, 'x', 42, [], {}, { version: 2, lessons: [] }, { version: 1 }, { version: 1, lessons: {} }]) {
      const r = parseLessonsFile(raw)
      expect(r.lessons).toEqual([])
      expect(r.warnings.length).toBeGreaterThan(0)
    }
  })
})

describe('parseStaticLesson', () => {
  it('keeps translated subtitles (subs) per sentence and drops blank, non-text or badly named ones', () => {
    const r = parseStaticLesson(
      lesson({
        sentences: [
          { id: 's1', text: 'Hello there.', subs: { vi: ' Xin chào. ', zh: '你好。', 'X Y': 'bad code', fr: '  ', de: 5 }, start: 0, end: 4 },
          { id: 's2', text: 'How are you?', subs: 'nope', start: 4, end: 9.5 },
          { id: 's3', text: 'Fine.', start: 9.5, end: 10 },
        ],
      }),
    )
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.value.sentences[0].subs).toEqual({ vi: 'Xin chào.', zh: '你好。' })
      expect(r.value.sentences[1]).not.toHaveProperty('subs')
      expect(r.value.sentences[2]).not.toHaveProperty('subs')
    }
  })

  it('still reads the older single-language field vi as subs.vi (subs.vi wins)', () => {
    const r = parseStaticLesson(
      lesson({
        sentences: [
          { id: 's1', text: 'Hello there.', vi: 'Xin chào.', start: 0, end: 4 },
          { id: 's2', text: 'How are you?', vi: 'Cũ', subs: { vi: 'Mới' }, start: 4, end: 9.5 },
          { id: 's3', text: 'Fine.', vi: 5, start: 9.5, end: 10 },
        ],
      }),
    )
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.value.sentences[0].subs).toEqual({ vi: 'Xin chào.' })
      expect(r.value.sentences[0]).not.toHaveProperty('vi')
      expect(r.value.sentences[1].subs).toEqual({ vi: 'Mới' })
      expect(r.value.sentences[2]).not.toHaveProperty('subs')
    }
  })

  it('applies defaults for langId, createdAt and missing sentence ids', () => {
    const r = parseStaticLesson(
      lesson({ langId: undefined, createdAt: undefined, sentences: [{ text: 'Hi.', start: 0, end: 2 }] }),
    )
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.value.langId).toBe('en')
      expect(r.value.createdAt).toBe(0)
      expect(r.value.sentences[0].id).toBe('test-l01-1')
    }
  })

  it('rejects duplicate sentence ids', () => {
    const s = { id: 'same', text: 'Hi.', start: 0, end: 2 }
    const r = parseStaticLesson(lesson({ sentences: [s, { ...s, start: 2, end: 4 }] }))
    expect(r.ok).toBe(false)
  })

  it('rejects a lesson whose kind is not "static"', () => {
    expect(parseStaticLesson(lesson({ kind: 'media' })).ok).toBe(false)
  })

  it('does not need a topic, and silently ignores a legacy one', () => {
    const { topic: _topic, ...withoutTopic } = lesson()
    void _topic
    for (const raw of [withoutTopic, lesson({ topic: 'Meeting people' }), lesson({ topic: 5 })]) {
      const r = parseStaticLesson(raw)
      expect(r.ok).toBe(true)
      if (r.ok) expect('topic' in r.value).toBe(false)
    }
    expect(parseLessonsFile(catalog([withoutTopic])).warnings).toEqual([])
  })

  it('silently ignores a legacy seriesId, even an empty one', () => {
    for (const seriesId of ['demo', '  ', 5]) {
      const r = parseStaticLesson(lesson({ seriesId }))
      expect(r.ok).toBe(true)
      if (r.ok) expect('seriesId' in r.value).toBe(false)
    }
    expect(parseLessonsFile(catalog([lesson()])).warnings).toEqual([])
  })
})

describe('Chinese lessons (langId zh, pinyin)', () => {
  const zh = (sentences: unknown[]) => lesson({ langId: 'zh', duration: 10, sentences })

  it('keeps langId zh and the pinyin of each sentence next to its Hanzi and Vietnamese', () => {
    const r = parseStaticLesson(zh([{ id: 'a', text: '你好，我叫小明。', pinyin: 'Nǐ hǎo, wǒ jiào Xiǎo Míng.', subs: { vi: 'Xin chào.' }, start: 0, end: 4 }]))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.value.langId).toBe('zh')
    expect(r.value.sentences[0]).toEqual({ id: 'a', text: '你好，我叫小明。', pinyin: 'Nǐ hǎo, wǒ jiào Xiǎo Míng.', subs: { vi: 'Xin chào.' }, start: 0, end: 4 })
  })

  it('a sentence without pinyin (or a blank one) has no pinyin key, as an English lesson never had one', () => {
    for (const pinyin of [undefined, '', '  ', 5]) {
      const r = parseStaticLesson(zh([{ id: 'a', text: '你好。', pinyin, start: 0, end: 4 }]))
      expect(r.ok && 'pinyin' in r.value.sentences[0]).toBe(false)
    }
    const en = parseStaticLesson(lesson())
    expect(en.ok && en.value.langId).toBe('en')
  })
})

describe('assetUrl', () => {
  it('joins the base and a relative path', () => {
    expect(assetUrl('lessons/voa/l01.mp3', '/')).toBe('/lessons/voa/l01.mp3')
    expect(assetUrl('lessons/voa/l01.mp3', '/fam/')).toBe('/fam/lessons/voa/l01.mp3')
  })

  it('tolerates a base without trailing slash and a leading ./ or /', () => {
    expect(assetUrl('./lessons/a.mp3', '/fam')).toBe('/fam/lessons/a.mp3')
    expect(assetUrl('/lessons/a.mp3', '/')).toBe('/lessons/a.mp3')
  })
})

describe('lessonAudioUrl', () => {
  const base = { audioUrl: 'lessons/voa/a.mp3', duration: 210.696, createdAt: 1796097068661 }
  it('keeps the path and adds a version that changes when the lesson is re-made', () => {
    const url = lessonAudioUrl(base, '/')
    expect(url.startsWith('/lessons/voa/a.mp3?v=')).toBe(true)
    expect(lessonAudioUrl(base, '/')).toBe(url)
    expect(lessonAudioUrl({ ...base, duration: 210.7 }, '/')).not.toBe(url)
    expect(lessonAudioUrl({ ...base, createdAt: base.createdAt + 1 }, '/')).not.toBe(url)
  })
})

describe('loadCatalog', () => {
  const lessonsFile = { version: 1, lessons: [lesson()] }
  const ok = (body: unknown) => ({ ok: true, status: 200, json: () => Promise.resolve(body) })

  /** Mock fetch: a null body makes the file fail (HTTP 404). Returns the requested URLs. */
  const mockFetch = (lessons: unknown) => {
    const calls: string[] = []
    vi.stubGlobal('fetch', (url: string) => {
      calls.push(url)
      return Promise.resolve(lessons === null ? { ok: false, status: 404, json: () => Promise.reject(new Error('x')) } : ok(lessons))
    })
    return calls
  }

  afterEach(() => vi.unstubAllGlobals())

  it('fetches the lessons file only', async () => {
    const calls = mockFetch(lessonsFile)
    const r = await loadCatalog()
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatch(/lessons\/index\.json$/)
    expect(r.error).toBeNull()
    expect(r.warnings).toEqual([])
    expect(r.lessons.map((l) => l.id)).toEqual(['test-l01'])
    expect('pictures' in r).toBe(false)
  })

  it('sets error when the lessons file fails', async () => {
    mockFetch(null)
    const r = await loadCatalog()
    expect(r.lessons).toEqual([])
    expect(r.error).toContain('Không tải được danh sách bài có sẵn')
  })

  it('does not throw when the network is down', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')))
    const r = await loadCatalog()
    expect(r.lessons).toEqual([])
    expect(r.error).not.toBeNull()
  })

  it('reports validation warnings', async () => {
    mockFetch({ version: 1, lessons: [null] })
    const r = await loadCatalog()
    expect(r.warnings).toHaveLength(1)
  })
})

describe('folders in the lessons file', () => {
  it('reads an optional lesson folder and rejects a bad one', () => {
    const ok = parseStaticLesson(lesson({ folder: '  Redo ' }))
    expect(ok.ok && ok.value.folder).toBe('Redo')
    const none = parseStaticLesson(lesson())
    expect(none.ok && 'folder' in none.value).toBe(false)
    expect(parseStaticLesson(lesson({ folder: '' })).ok).toBe(false)
    expect(parseStaticLesson(lesson({ folder: 'x'.repeat(31) })).ok).toBe(false)
  })

  it('reads the folders list (passwords) of the file', () => {
    const hash = 'b'.repeat(64)
    const r = parseLessonsFile({ version: 1, lessons: [lesson()], folders: [{ name: 'Lubi', lock: { salt: 's', hash } }] })
    expect(r.folders).toEqual([{ name: 'Lubi', lock: { salt: 's', hash } }])
    expect(parseLessonsFile(catalog([lesson()])).folders).toBeUndefined()
  })
})

describe('vocab of a lesson', () => {
  it('is optional, validated and left out when empty', () => {
    const ok = parseStaticLesson(lesson({ vocab: [{ word: ' hello ', meaning: 'xin chào' }] }))
    expect(ok.ok && ok.value.vocab).toEqual([{ word: 'hello', meaning: 'xin chào' }])
    const none = parseStaticLesson(lesson())
    expect(none.ok && 'vocab' in none.value).toBe(false)
    const empty = parseStaticLesson(lesson({ vocab: [] }))
    expect(empty.ok && 'vocab' in empty.value).toBe(false)
    expect(parseStaticLesson(lesson({ vocab: 'x' })).ok).toBe(false)
    expect(parseStaticLesson(lesson({ vocab: [{ word: 'a' }] })).ok).toBe(false)
  })
})

describe('loadLessons (folder files)', () => {
  const a = lesson({ id: 'a1-x', level: 'A1' })
  const b = lesson({ id: 'redo-x', level: 'A2', folder: 'Redo 1' })
  const index = {
    version: 1,
    folders: [{ name: 'A1', file: 'a1.json' }, { name: 'Redo 1', file: 'redo-1.json', lock: { salt: 's', hash: 'f'.repeat(64) } }, { name: 'Empty' }],
  }
  const serve = (files: Record<string, unknown>) => (path: string) =>
    path in files ? Promise.resolve(files[path]) : Promise.reject(new Error('HTTP 404'))

  it('merges the lessons of the folder files in folder order and keeps the folder list', async () => {
    const r = await loadLessons(serve({ 'lessons/index.json': index, 'lessons/a1.json': { version: 1, lessons: [a] }, 'lessons/redo-1.json': { version: 1, lessons: [b] } }))
    expect(r.lessons.map((l) => l.id)).toEqual(['a1-x', 'redo-x'])
    expect(r.folders?.map((f) => f.name)).toEqual(['A1', 'Redo 1', 'Empty'])
    expect(r.folders?.[1].lock).toBeDefined()
    expect(r.warnings).toEqual([])
  })

  it('does not fetch the file of a hidden folder, unless the admin asks for it', async () => {
    const hiddenIndex = { version: 1, folders: [{ name: 'A1', file: 'a1.json' }, { name: 'Redo 1', file: 'redo-1.json', hidden: true }] }
    const asked: string[] = []
    const fetchFn = (path: string) => {
      asked.push(path)
      return serve({ 'lessons/index.json': hiddenIndex, 'lessons/a1.json': { version: 1, lessons: [a] }, 'lessons/redo-1.json': { version: 1, lessons: [b] } })(path)
    }
    const learner = await loadLessons(fetchFn)
    expect(asked).toEqual(['lessons/index.json', 'lessons/a1.json'])
    expect(learner.lessons.map((l) => l.id)).toEqual(['a1-x'])
    expect(learner.folders?.[1].hidden).toBe(true)
    const admin = await loadLessons(fetchFn, true)
    expect(admin.lessons.map((l) => l.id)).toEqual(['a1-x', 'redo-x'])
  })

  it('a folder file that fails only loses its own lessons', async () => {
    const r = await loadLessons(serve({ 'lessons/index.json': index, 'lessons/a1.json': { version: 1, lessons: [a] } }))
    expect(r.lessons.map((l) => l.id)).toEqual(['a1-x'])
    expect(r.warnings).toEqual(['Không đọc được file thư mục redo-1.json.'])
  })

  it('refuses a file name that is a path and skips a lesson id seen in two files', async () => {
    const bad = { version: 1, folders: [{ name: 'X', file: '../secret.json' }, { name: 'A1', file: 'a1.json' }, { name: 'Y', file: 'y.json' }] }
    const r = await loadLessons(serve({ 'lessons/index.json': bad, 'lessons/a1.json': { version: 1, lessons: [a] }, 'lessons/y.json': { version: 1, lessons: [a] } }))
    expect(r.lessons.map((l) => l.id)).toEqual(['a1-x'])
    expect(r.warnings).toHaveLength(2)
  })

  it('still reads the old single file', async () => {
    const r = await loadLessons(serve({ 'lessons/index.json': { version: 1, lessons: [a], folders: [{ name: 'Lubi' }] } }))
    expect(r.lessons).toHaveLength(1)
    expect(r.folders).toEqual([{ name: 'Lubi' }])
  })

  it('rejects when index.json itself cannot be loaded', async () => {
    await expect(loadLessons(serve({}))).rejects.toThrow()
  })
})
