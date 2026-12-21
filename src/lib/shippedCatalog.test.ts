import { describe, expect, it } from 'vitest'
import shippedIndex from '../../public/lessons/index.json'
import { FOLDER_FILE, loadLessons, parseLessonsFile } from './catalog.ts'
import { folderOf, parseFolders } from './folders.ts'

/** The folder files next to index.json, by file name. */
const folderFiles = Object.fromEntries(
  Object.entries(import.meta.glob('../../public/lessons/*.json', { eager: true, import: 'default' }))
    .map(([path, data]) => [path.split('/').pop() as string, data])
    .filter(([name]) => name !== 'index.json'),
)

/** Guards the real data in public/lessons/, so a typo there is caught by `npm test`. */
describe('shipped catalogs', () => {
  const listed = (shippedIndex.folders as { name: string; file?: string }[]).filter((f) => f.file)
  const parts = listed.map((f) => parseLessonsFile(folderFiles[f.file as string]))
  const lessonsFile = { lessons: parts.flatMap((p) => p.lessons), warnings: parts.flatMap((p) => p.warnings) }
  const catalog = { lessons: lessonsFile.lessons }
  const entries = parseFolders(shippedIndex.folders)

  it('the lessons are split by folder: index.json lists the folders, each file holds the lessons of its folder', () => {
    expect(Object.keys(shippedIndex).sort()).toEqual(['folders', 'version'])
    expect(listed.length).toBeGreaterThan(0)
    expect(new Set(listed.map((f) => f.file)).size).toBe(listed.length)
    expect(Object.keys(folderFiles).sort()).toEqual(listed.map((f) => f.file as string).sort())
    for (const f of listed) {
      const file = f.file as string
      expect(file, f.name).toMatch(FOLDER_FILE)
      const parsed = parseLessonsFile(folderFiles[file])
      expect(parsed.warnings, file).toEqual([])
      expect(Object.keys(folderFiles[file] as object).sort(), file).toEqual(['lessons', 'version'])
      expect(parsed.lessons.length, file).toBeGreaterThan(0)
      for (const l of parsed.lessons) expect(folderOf(l).toLowerCase(), `${l.id} in ${file}`).toBe(f.name.toLowerCase())
    }
    expect(entries.length).toBe((shippedIndex.folders as unknown[]).length)
  })

  it('the app loader reads index.json and every folder file into the same lessons', async () => {
    const loaded = await loadLessons((path) => {
      const name = path.split('/').pop() as string
      return Promise.resolve(name === 'index.json' ? shippedIndex : folderFiles[name])
    }, true)
    expect(loaded.warnings).toEqual([])
    expect(loaded.lessons.map((l) => l.id).sort()).toEqual(lessonsFile.lessons.map((l) => l.id).sort())
  })

  it('the lessons have no validation warnings', () => {
    expect(lessonsFile.warnings).toEqual([])
  })

  it('the picture project is gone: no public/pictures folder is shipped', () => {
    expect(Object.keys(import.meta.glob('../../public/pictures/*'))).toEqual([])
  })

  it('ignores the legacy seriesId of every lesson', () => {
    // The lesson this test used to name (voa-l01-welcome) is no longer shipped, so it checks them all.
    expect(catalog.lessons.length).toBeGreaterThan(0)
    expect(catalog.lessons.filter((l) => 'seriesId' in l)).toEqual([])
  })
})
