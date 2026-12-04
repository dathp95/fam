import { describe, expect, it } from 'vitest'
import { favoriteAudio } from './favoriteOffline.ts'
import type { FolderDef } from './folders.ts'

const lesson = (id: string, folder: string) => ({ id, folder, level: 'A1' as const })
const lessons = [lesson('a1', 'Alpha'), lesson('a2', 'Alpha'), lesson('b1', 'Beta'), lesson('c1', 'Secret')]
const url = (l: { id: string }) => `audio/${l.id}.mp3`
const none = { folders: [], lessons: [] }

describe('favoriteAudio', () => {
  it('lists starred lessons first, then the files of starred folders, without repeats', () => {
    const r = favoriteAudio(lessons, [], new Set(), { folders: ['Alpha'], lessons: ['b1', 'a2'] }, url)
    expect(r.urls).toEqual(['audio/b1.mp3', 'audio/a2.mp3', 'audio/a1.mp3'])
    expect(r.folders.get('Alpha')).toEqual(['audio/a1.mp3', 'audio/a2.mp3'])
    expect(r.lessons.get('b1')).toBe('audio/b1.mp3')
  })
  it('has nothing without stars', () => {
    expect(favoriteAudio(lessons, [], new Set(), none, url).urls).toEqual([])
  })
  it('skips a starred folder that is hidden or locked and not unlocked, and unknown ids', () => {
    const defs: FolderDef[] = [{ name: 'Secret', lock: { salt: 's', hash: 'h'.repeat(64) } }, { name: 'Beta', hidden: true }]
    const r = favoriteAudio(lessons, defs, new Set(), { folders: ['Secret', 'Beta'], lessons: ['zzz', 'c1'] }, url)
    expect(r.urls).toEqual([])
    const open = favoriteAudio(lessons, defs, new Set(['Secret']), { folders: ['Secret'], lessons: [] }, url)
    expect(open.urls).toEqual(['audio/c1.mp3'])
  })
})
