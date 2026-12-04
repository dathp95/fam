import { describe, expect, it } from 'vitest'
import indexHtml from '../../index.html?raw'
import headers from '../../public/_headers?raw'
import { sha256Hex } from './sha256.ts'

const policy = /Content-Security-Policy: (.+)/.exec(headers)?.[1] ?? ''
/** The CSP form of a script's hash: base64 of its SHA-256. */
const cspHash = (text: string): string => {
  const hex = sha256Hex(text)
  const bytes = hex.match(/../g)!.map((h) => String.fromCharCode(parseInt(h, 16)))
  return `'sha256-${btoa(bytes.join(''))}'`
}

describe('public/_headers', () => {
  it('allows the inline theme script of index.html by its hash, and no other inline script', () => {
    const scripts = [...indexHtml.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1])
    expect(scripts).toHaveLength(1)
    expect(policy).toContain(`script-src 'self' ${cspHash(scripts[0])}`)
    expect(policy).not.toMatch(/script-src[^;]*unsafe-inline/)
  })
  it('keeps the strict basics', () => {
    expect(policy).toContain("default-src 'self'")
    expect(policy).toContain("object-src 'none'")
    expect(policy).toContain("frame-ancestors 'none'")
    expect(headers).toContain('X-Content-Type-Options: nosniff')
    expect(headers).toContain('Referrer-Policy:')
  })
})
