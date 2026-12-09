import { describe, expect, it, vi } from 'vitest'
import { deleteCatalogLesson, moveCatalogLesson, publishLesson, uploadLessonAudio, setFolderPassword } from './adminPublish.ts'
import type { StaticLesson } from './types.ts'

const lesson: StaticLesson = {
  id: 'voa-l90-a',
  kind: 'static',
  title: 'Test',
  langId: 'en',
  createdAt: 1,
  audioUrl: 'lessons/voa/voa-l90-a.mp3',
  duration: 10,
  sentences: [{ id: 's1', text: 'Hi.', start: 0, end: 2 }],
  level: 'A1',
  source: { name: 'n', url: 'https://example.com', license: 'l' },
  order: 1,
}

const reply = (status: number, body: unknown) =>
  vi.fn(() => Promise.resolve({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) } as Response))

describe('publishLesson', () => {
  it('POSTs {lesson, force} as JSON to <base>__admin/publish-lesson', async () => {
    const fetchFn = reply(200, { ok: true, id: 'voa-l90-a', action: 'added', audio: 'lessons/voa/voa-l90-a.mp3' })
    const r = await publishLesson(lesson, false, fetchFn as unknown as typeof fetch, '/')
    expect(r).toEqual({ ok: true, id: 'voa-l90-a', action: 'added', audio: 'lessons/voa/voa-l90-a.mp3' })
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/__admin/publish-lesson')
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json')
    expect(JSON.parse(init.body as string)).toEqual({ lesson, force: false })
  })

  it('works under a sub-path base and sends force: true', async () => {
    const fetchFn = reply(200, { ok: true, id: 'voa-l90-a', action: 'replaced', audio: 'a' })
    const r = await publishLesson(lesson, true, fetchFn as unknown as typeof fetch, '/fam')
    expect(r.ok && r.action).toBe('replaced')
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/fam/__admin/publish-lesson')
    expect(JSON.parse(init.body as string).force).toBe(true)
  })

  it('returns the script error and the "exists" flag', async () => {
    const fetchFn = reply(400, { ok: false, error: 'Bài "voa-l90-a" đã có trong danh mục.', exists: true })
    const r = await publishLesson(lesson, false, fetchFn as unknown as typeof fetch, '/')
    expect(r).toEqual({ ok: false, error: 'Bài "voa-l90-a" đã có trong danh mục.', exists: true })
  })

  it('returns other errors without the exists flag', async () => {
    const fetchFn = reply(400, { ok: false, error: 'Không tìm thấy file audio.' })
    const r = await publishLesson(lesson, false, fetchFn as unknown as typeof fetch, '/')
    expect(r).toEqual({ ok: false, error: 'Không tìm thấy file audio.', exists: false })
  })

  it('reports a 403 from the bridge', async () => {
    const fetchFn = reply(403, { ok: false, error: 'Chỉ nhận yêu cầu từ chính máy này.' })
    const r = await publishLesson(lesson, false, fetchFn as unknown as typeof fetch, '/')
    expect(r.ok).toBe(false)
  })

  it('handles a non-JSON answer (e.g. the production server has no bridge)', async () => {
    const fetchFn = vi.fn(() => Promise.resolve({ ok: false, status: 404, json: () => Promise.reject(new Error('x')) } as unknown as Response))
    const r = await publishLesson(lesson, false, fetchFn as unknown as typeof fetch, '/')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain('404')
  })

  it('handles a network error without throwing', async () => {
    const r = await publishLesson(lesson, false, (() => Promise.reject(new Error('down'))) as unknown as typeof fetch, '/')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain('npm run dev')
  })

  it('does not report success for an ok answer without an id', async () => {
    const r = await publishLesson(lesson, false, reply(200, { ok: true }) as unknown as typeof fetch, '/')
    expect(r.ok).toBe(false)
  })
})

describe('moveCatalogLesson', () => {
  it('POSTs {id, to} to <base>__admin/move-lesson', async () => {
    const fetchFn = reply(200, { ok: true, id: 'a-1', action: 'moved' })
    expect(await moveCatalogLesson('a-1', 'top', fetchFn as unknown as typeof fetch, '/fam')).toEqual({ ok: true })
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/fam/__admin/move-lesson')
    expect(JSON.parse(init.body as string)).toEqual({ id: 'a-1', to: 'top' })
  })
  it('returns the script error and survives a network error', async () => {
    expect(await moveCatalogLesson('x', 'bottom', reply(400, { ok: false, error: 'Không có bài.' }) as unknown as typeof fetch, '/')).toEqual({ ok: false, error: 'Không có bài.' })
    expect((await moveCatalogLesson('x', 'up', (() => Promise.reject(new Error('down'))) as unknown as typeof fetch, '/')).ok).toBe(false)
  })
})

describe('deleteCatalogLesson', () => {
  it('POSTs {id} to <base>__admin/delete-lesson', async () => {
    const fetchFn = reply(200, { ok: true, id: 'voa-l90-a', action: 'deleted' })
    const r = await deleteCatalogLesson('voa-l90-a', fetchFn as unknown as typeof fetch, '/fam')
    expect(r).toEqual({ ok: true, id: 'voa-l90-a' })
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/fam/__admin/delete-lesson')
    expect(JSON.parse(init.body as string)).toEqual({ id: 'voa-l90-a' })
  })

  it('returns the script error', async () => {
    const r = await deleteCatalogLesson('x', reply(400, { ok: false, error: 'Không có bài "x" trong danh mục.' }) as unknown as typeof fetch, '/')
    expect(r).toEqual({ ok: false, error: 'Không có bài "x" trong danh mục.' })
  })

  it('handles a network error and odd answers without throwing', async () => {
    const down = await deleteCatalogLesson('x', (() => Promise.reject(new Error('down'))) as unknown as typeof fetch, '/')
    expect(down.ok).toBe(false)
    const odd = await deleteCatalogLesson('x', reply(200, { ok: true }) as unknown as typeof fetch, '/')
    expect(odd.ok).toBe(false)
  })
})

describe('uploadLessonAudio', () => {
  const reply = (status: number, body: unknown) => vi.fn(() => Promise.resolve({ ok: status < 300, status, json: () => Promise.resolve(body) } as Response))
  it('posts the raw audio to the upload path with the id', async () => {
    const f = reply(200, { ok: true, id: 'voa-l90-a' })
    const blob = new Blob(['abc'])
    expect(await uploadLessonAudio('voa-l90-a', blob, f, '/')).toEqual({ ok: true })
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/__admin/upload-audio?id=voa-l90-a')
    expect(init.method).toBe('POST')
    expect(init.body).toBe(blob)
  })
  it('reports the server error, and a network failure', async () => {
    expect(await uploadLessonAudio('x', new Blob(['a']), reply(413, { ok: false, error: 'Quá lớn' }), '/')).toEqual({ ok: false, error: 'Quá lớn' })
    const down = vi.fn(() => Promise.reject(new Error('net')))
    const r = await uploadLessonAudio('x', new Blob(['a']), down, '/')
    expect(r.ok).toBe(false)
  })
})

describe('setFolderPassword', () => {
  const reply = (status: number, body: unknown) => vi.fn(() => Promise.resolve({ ok: status < 300, status, json: () => Promise.resolve(body) } as Response))
  it('posts name and password as JSON', async () => {
    const f = reply(200, { ok: true, locked: true })
    expect(await setFolderPassword('Lubi', 'pw', f, '/')).toEqual({ ok: true, locked: true })
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/__admin/set-folder')
    expect(JSON.parse(init.body as string)).toEqual({ name: 'Lubi', password: 'pw' })
  })
  it('reports server errors and network failure', async () => {
    expect(await setFolderPassword('L', null, reply(400, { ok: false, error: 'Sai' }), '/')).toEqual({ ok: false, error: 'Sai' })
    expect((await setFolderPassword('L', null, vi.fn(() => Promise.reject(new Error('x'))), '/')).ok).toBe(false)
  })
})
