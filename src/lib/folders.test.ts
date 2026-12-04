import { describe, expect, it } from 'vitest'
import {
  checkPassword,
  cleanFolderName,
  folderOf,
  hashPassword,
  isClosed,
  lessonsInFolder,
  listFolders,
  makeLock,
  openLessons,
  parseFolders,
  parseUnlocked,
  unlockToken,
  type FolderDef,
} from './folders.ts'
import type { StaticLesson } from './types.ts'

const lesson = (id: string, level: 'A1' | 'A2', folder?: string) => ({ id, level, ...(folder && { folder }) }) as unknown as StaticLesson

describe('cleanFolderName', () => {
  it('trims, collapses spaces and limits the length', () => {
    expect(cleanFolderName('  Re  do ')).toBe('Re do')
    expect(cleanFolderName('')).toBeNull()
    expect(cleanFolderName('   ')).toBeNull()
    expect(cleanFolderName('x'.repeat(31))).toBeNull()
    expect(cleanFolderName('x'.repeat(30))).toBe('x'.repeat(30))
    expect(cleanFolderName(5)).toBeNull()
    expect(cleanFolderName('a\u0001b')).toBeNull()
  })
})

describe('password lock', () => {
  it('accepts the right password only', () => {
    const lock = makeLock('s1', 'bí mật')
    expect(lock.hash).toBe(hashPassword('s1', 'bí mật'))
    expect(checkPassword(lock, 'bí mật')).toBe(true)
    expect(checkPassword(lock, 'bi mat')).toBe(false)
    expect(checkPassword(lock, '')).toBe(false)
    expect(checkPassword({ ...lock, salt: 's2' }, 'bí mật')).toBe(false)
  })
})

describe('parseFolders', () => {
  const hash = 'a'.repeat(64)
  it('keeps valid folders and drops bad or duplicate ones', () => {
    expect(
      parseFolders([
        { name: 'Lubi', lock: { salt: 's', hash } },
        { name: 'Redo' },
        { name: 'lubi' },
        { name: '' },
        { name: 'Bad', lock: { salt: 's', hash: 'zz' } },
        'x',
        null,
      ]),
    ).toEqual([{ name: 'Lubi', lock: { salt: 's', hash } }, { name: 'Redo' }, { name: 'Bad' }])
    expect(parseFolders(undefined)).toEqual([])
  })
})

describe('folders of lessons', () => {
  const lessons = [lesson('a', 'A1'), lesson('b', 'A2'), lesson('c', 'A1', 'Redo'), lesson('d', 'A2', 'Lubi'), lesson('e', 'A1')]
  const defs: FolderDef[] = [{ name: 'Lubi', lock: { salt: 's', hash: 'a'.repeat(64) } }]

  it('a lesson is in its folder, otherwise in its level', () => {
    expect(folderOf(lesson('a', 'A1'))).toBe('A1')
    expect(folderOf(lesson('c', 'A1', 'Redo'))).toBe('Redo')
  })

  it('lists the folders of the catalog list first (that is the order the admin sets), then the levels, then the rest', () => {
    expect(listFolders(lessons, defs)).toEqual([
      { name: 'Lubi', count: 1, locked: true, hidden: false },
      { name: 'A1', count: 2, locked: false, hidden: false },
      { name: 'A2', count: 1, locked: false, hidden: false },
      { name: 'Redo', count: 1, locked: false, hidden: false },
    ])
    const ordered: FolderDef[] = [{ name: 'Redo' }, { name: 'A2' }, { name: 'A1' }, { name: 'Lubi' }]
    expect(listFolders(lessons, ordered).map((f) => f.name)).toEqual(['Redo', 'A2', 'A1', 'Lubi'])
  })

  it('leaves out folders with no lessons and matches names ignoring case', () => {
    expect(listFolders([lesson('a', 'A1')], [{ name: 'Empty' }])).toEqual([{ name: 'A1', count: 1, locked: false, hidden: false }])
    expect(lessonsInFolder(lessons, 'redo').map((l) => l.id)).toEqual(['c'])
    expect(lessonsInFolder(lessons, 'A1').map((l) => l.id)).toEqual(['a', 'e'])
  })

  it('lists an empty folder only when asked (admin)', () => {
    expect(listFolders([lesson('a', 'A1')], [{ name: 'Empty' }], true)).toEqual([
      { name: 'Empty', count: 0, locked: false, hidden: false },
      { name: 'A1', count: 1, locked: false, hidden: false },
    ])
  })

  it('a hidden folder is never listed for learners, nor are its lessons; the admin sees it', () => {
    const hid: FolderDef[] = [{ name: 'Secret', hidden: true }]
    const ls = [lesson('a', 'A1'), lesson('s', 'A1', 'Secret')]
    expect(listFolders(ls, hid).map((f) => f.name)).toEqual(['A1'])
    expect(listFolders(ls, hid, true).find((f) => f.name === 'Secret')).toEqual({ name: 'Secret', count: 1, locked: false, hidden: true })
    expect(isClosed(hid, new Set(['Secret']), 'Secret')).toBe(true) // unlocking does not matter
    expect(openLessons(ls, hid, new Set()).map((l) => l.id)).toEqual(['a'])
    expect(parseFolders([{ name: 'S', hidden: true }, { name: 'T', hidden: 'yes' }])).toEqual([{ name: 'S', hidden: true }, { name: 'T' }])
  })

  it('hides the lessons of a locked folder until it is unlocked', () => {
    expect(isClosed(defs, new Set(), 'Lubi')).toBe(true)
    expect(isClosed(defs, new Set([unlockToken(defs[0])]), 'Lubi')).toBe(false)
    expect(isClosed(defs, new Set(), 'Redo')).toBe(false)
    expect(openLessons(lessons, defs, new Set()).map((l) => l.id)).toEqual(['a', 'b', 'c', 'e'])
    expect(openLessons(lessons, defs, new Set([unlockToken(defs[0])])).map((l) => l.id)).toEqual(['a', 'b', 'c', 'd', 'e'])
  })

  it('locks a folder again when its password changes, and ignores unlocks saved as plain names', () => {
    const before = new Set([unlockToken(defs[0])])
    const changed = [{ ...defs[0], lock: makeLock('new-salt', 'other') }, ...defs.slice(1)]
    expect(isClosed(defs, before, 'Lubi')).toBe(false)
    expect(isClosed(changed, before, 'Lubi')).toBe(true)
    expect(isClosed(defs, new Set(['Lubi']), 'Lubi')).toBe(true) // the old format: asked once more
  })
})

describe('parseUnlocked', () => {
  it('reads a list of names and ignores anything else', () => {
    expect([...parseUnlocked('["Lubi","Redo",3]')]).toEqual(['Lubi', 'Redo'])
    expect(parseUnlocked(null).size).toBe(0)
    expect(parseUnlocked('{bad').size).toBe(0)
    expect(parseUnlocked('{"a":1}').size).toBe(0)
  })
})
