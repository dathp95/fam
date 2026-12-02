import { describe, expect, it } from 'vitest'
import { sha256Hex } from './sha256.ts'
import { DICTATION_ENABLED, EDITOR_KEY_HASH, hasAdminAccess, hasAdminParam, hasEditorParam, isAdminMode, isSourcePickerVisible, SOURCE_PICKER_ENABLED } from './features.ts'

// A key made up for the tests: the real one is never written in the code, only its hash.
const KEY = 'test-key@1'
const HASH = sha256Hex(KEY)

describe('hasAdminParam', () => {
  it('needs the admin key as the value of the admin parameter', () => {
    expect(hasAdminParam(`?admin=${encodeURIComponent(KEY)}`, HASH)).toBe(true)
    expect(hasAdminParam(`?x=1&admin=${encodeURIComponent(KEY)}`, HASH)).toBe(true)
    expect(hasAdminParam(`?admin=${KEY}`, HASH)).toBe(true)
  })

  it('is false without the key, with a wrong key, or with the old bare ?admin', () => {
    expect(hasAdminParam('?admin', HASH)).toBe(false)
    expect(hasAdminParam('?admin=', HASH)).toBe(false)
    expect(hasAdminParam('?admin=1', HASH)).toBe(false)
    expect(hasAdminParam('?admin=TEST-key@1', HASH)).toBe(false)
    expect(hasAdminParam(`?administrator=${KEY}`, HASH)).toBe(false)
    expect(hasAdminParam('', HASH)).toBe(false)
    expect(hasAdminParam('?', HASH)).toBe(false)
    expect(hasAdminParam('?administrator=1', HASH)).toBe(false)
    expect(hasAdminParam('?user=admin', HASH)).toBe(false)
  })
})

describe('editor key', () => {
  const EDITOR = 'editor-key@1'
  const EHASH = sha256Hex(EDITOR)
  it('opens the admin tools but is not the master key (no delete)', () => {
    expect(hasAdminAccess(`?admin=${EDITOR}`, HASH, EHASH)).toBe(true)
    expect(hasAdminParam(`?admin=${EDITOR}`, HASH)).toBe(false)
    expect(hasEditorParam(`?admin=${EDITOR}`, EHASH)).toBe(true)
  })
  it('the master key opens the tools too, a wrong key nothing', () => {
    expect(hasAdminAccess(`?admin=${KEY}`, HASH, EHASH)).toBe(true)
    expect(hasAdminAccess('?admin=nope', HASH, EHASH)).toBe(false)
    expect(hasAdminAccess('', HASH, EHASH)).toBe(false)
  })
  it('the two hashes differ', () => {
    expect(EDITOR_KEY_HASH).not.toBe(sha256Hex(''))
  })
})

describe('isSourcePickerVisible', () => {
  it('is hidden by default for regular learners', () => {
    expect(SOURCE_PICKER_ENABLED).toBe(false)
    expect(isSourcePickerVisible('')).toBe(false)
  })

  it('is shown to an admin even while the switch is off', () => {
    expect(isSourcePickerVisible(`?admin=${KEY}`, undefined, undefined, HASH)).toBe(true)
  })

  it('is shown to everyone when the switch is on', () => {
    expect(isSourcePickerVisible('', true)).toBe(true)
    expect(isSourcePickerVisible(`?admin=${KEY}`, true, undefined, HASH)).toBe(true)
  })
})

describe('admin mode only exists in dev', () => {
  it('needs both the dev server and ?admin', () => {
    expect(isAdminMode(`?admin=${KEY}`, true, HASH)).toBe(true)
    expect(isAdminMode('', true, HASH)).toBe(false)
    expect(isAdminMode(`?admin=${KEY}`, false, HASH)).toBe(false)
    expect(isAdminMode('?admin', true, HASH)).toBe(false)
  })
  it('keeps the source picker hidden on a production build even with ?admin', () => {
    expect(isSourcePickerVisible(`?admin=${KEY}`, false, false, HASH)).toBe(false)
    expect(isSourcePickerVisible(`?admin=${KEY}`, false, true, HASH)).toBe(true)
  })
})

describe('DICTATION_ENABLED', () => {
  it('is off while FAM is a listening app', () => {
    expect(DICTATION_ENABLED).toBe(false)
  })
})
