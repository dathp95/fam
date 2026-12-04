import { describe, expect, it } from 'vitest'
import { fraction, prefetchAudio, type PrefetchEnv } from './offline.ts'

function fakeEnv(opts: { cached?: string[]; failOn?: string; missing?: string; worker?: boolean } = {}): PrefetchEnv & { fetched: string[] } {
  const stored = new Set(opts.cached ?? [])
  const fetched: string[] = []
  return {
    fetched,
    hasWorker: () => opts.worker ?? true,
    isCached: async (url) => stored.has(url),
    fetch: (async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url === opts.failOn) throw new TypeError('offline')
      fetched.push(url)
      if (url === opts.missing) return new Response('no', { status: 404 })
      stored.add(url) // the worker stores it
      return new Response(new Uint8Array(10), { status: 200 })
    }) as typeof fetch,
  }
}

describe('fraction', () => {
  it('fills with finished files and the part of the current one', () => {
    expect(fraction(0, 4)).toBe(0)
    expect(fraction(2, 4)).toBe(0.5)
    expect(fraction(2, 4, 0.5)).toBe(0.625)
    expect(fraction(4, 4)).toBe(1)
    expect(fraction(0, 0)).toBe(0)
    expect(fraction(3, 4, 5)).toBe(1)
  })
})

describe('prefetchAudio', () => {
  const signal = () => new AbortController().signal
  it('fetches what is missing, skips what is stored, and ends done', async () => {
    const env = fakeEnv({ cached: ['b'] })
    const seen: number[] = []
    const result = await prefetchAudio(['a', 'b', 'c'], (d) => seen.push(d), signal(), env)
    expect(result).toBe('done')
    expect(env.fetched).toEqual(['a', 'c'])
    expect(seen.at(-1)).toBe(3)
  })
  it('stops with failed on a network error, keeping the files already done', async () => {
    const env = fakeEnv({ failOn: 'b' })
    const seen: number[] = []
    expect(await prefetchAudio(['a', 'b', 'c'], (d) => seen.push(d), signal(), env)).toBe('failed')
    expect(env.fetched).toEqual(['a'])
    expect(seen.at(-1)).toBe(1)
  })
  it('skips a file that does not exist but reports failed at the end', async () => {
    const env = fakeEnv({ missing: 'a' })
    expect(await prefetchAudio(['a', 'b'], () => {}, signal(), env)).toBe('failed')
    expect(env.fetched).toEqual(['a', 'b'])
  })
  it('does nothing without a service worker', async () => {
    const env = fakeEnv({ worker: false })
    expect(await prefetchAudio(['a'], () => {}, signal(), env)).toBe('unavailable')
    expect(env.fetched).toEqual([])
  })
  it('stops when aborted', async () => {
    const ctl = new AbortController()
    ctl.abort()
    expect(await prefetchAudio(['a'], () => {}, ctl.signal, fakeEnv())).toBe('aborted')
  })
})
