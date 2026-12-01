import { describe, expect, it } from 'vitest'
import shippedIndex from '../../public/lessons/index.json'
import shippedPictures from '../../public/pictures/index.json'
import { FOLDER_FILE, loadLessons, parseLessonsFile, parsePicturesFile } from './catalog.ts'
import { folderOf, parseFolders } from './folders.ts'
import { contentIssues } from './pictures.ts'

/** Files in public/pictures/ (paths are relative to this test file). */
const pictureFiles = Object.keys(import.meta.glob('../../public/pictures/*.webp')).map((p) => p.split('/').pop())

/** The folder files next to index.json, by file name. */
const folderFiles = Object.fromEntries(
  Object.entries(import.meta.glob('../../public/lessons/*.json', { eager: true, import: 'default' }))
    .map(([path, data]) => [path.split('/').pop() as string, data])
    .filter(([name]) => name !== 'index.json'),
)

/** Guards the real data in public/lessons/index.json and public/pictures/index.json, so a typo there is caught by `npm test`. */
describe('shipped catalogs', () => {
  const listed = (shippedIndex.folders as { name: string; file?: string }[]).filter((f) => f.file)
  const parts = listed.map((f) => parseLessonsFile(folderFiles[f.file as string]))
  const lessonsFile = { lessons: parts.flatMap((p) => p.lessons), warnings: parts.flatMap((p) => p.warnings) }
  const catalog = { ...parsePicturesFile(shippedPictures as unknown), lessons: lessonsFile.lessons }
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
    })
    expect(loaded.warnings).toEqual([])
    expect(loaded.lessons.map((l) => l.id).sort()).toEqual(lessonsFile.lessons.map((l) => l.id).sort())
  })

  it('the lessons have no validation warnings', () => {
    expect(lessonsFile.warnings).toEqual([])
  })

  it('pictures file has no validation warnings and only version + pictures', () => {
    expect(catalog.warnings).toEqual([])
    expect(Object.keys(shippedPictures).sort()).toEqual(['pictures', 'version'])
  })

  it('has at least one picture, with unique "met-<objectId>" ids', () => {
    expect(catalog.pictures.length).toBeGreaterThan(0)
    const ids = catalog.pictures.map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^met-\d+$/)
  })

  it('every picture follows the content rules (3–5 Vietnamese sentences, 3–5 short English ones)', () => {
    for (const p of catalog.pictures) expect(contentIssues(p), p.id).toEqual([])
  })

  it('every picture has a complete commentary and no dimensions in its description', () => {
    for (const p of catalog.pictures) {
      for (const key of ['story', 'view', 'takeaway'] as const) {
        expect(p.commentary[key].trim().length, `${p.id} commentary.${key}`).toBeGreaterThan(0)
      }
      expect(p.commentary.takeaway.startsWith('Rút ra'), `${p.id} takeaway must not carry the label`).toBe(false)
      for (const sentence of p.description) expect(sentence.toLowerCase(), p.id).not.toContain('kích thước')
      expect(p.byline, `${p.id} byline`).toBeTruthy()
    }
  })

  it('every picture points to an existing image named after its id', () => {
    for (const p of catalog.pictures) {
      expect(p.image.src, p.id).toBe(`pictures/${p.id}.webp`)
      expect(pictureFiles, `file for ${p.id}`).toContain(`${p.id}.webp`)
      expect(p.image.width).toBeGreaterThan(0)
      expect(p.image.height).toBeGreaterThan(0)
      expect(p.image.alt.length, `alt of ${p.id}`).toBeGreaterThan(0)
    }
  })

  it('every credit is a Vietnamese Met Open Access credit with a museum link', () => {
    for (const p of catalog.pictures) {
      expect(p.image.credit.url, p.id).toMatch(/^https:\/\/www\.metmuseum\.org\/art\/collection\/search\/\d+$/)
      expect(p.image.credit.text, p.id).toContain('The Metropolitan Museum of Art')
      expect(p.image.credit.text, p.id).toMatch(/Ảnh thuộc phạm vi công cộng \(Met Open Access\)\.$/)
      expect(p.image.credit.url.endsWith(p.id.replace('met-', '')), p.id).toBe(true)
    }
  })

  it('contains Hokusai’s Great Wave as met-39799 with the approved content', () => {
    const wave = catalog.pictures.find((p) => p.id === 'met-39799')
    expect(wave).toBeDefined()
    expect(wave?.image).toMatchObject({ src: 'pictures/met-39799.webp', width: 1600, height: 1094 })
    expect(wave?.image.credit).toEqual({
      text: 'Katsushika Hokusai, "Under the Wave off Kanagawa" (The Great Wave), khoảng 1830–32. Bảo tàng Nghệ thuật Metropolitan (The Metropolitan Museum of Art), Bộ sưu tập Howard Mansfield, mua bằng Quỹ Rogers, 1936. Ảnh thuộc phạm vi công cộng (Met Open Access).',
      url: 'https://www.metmuseum.org/art/collection/search/39799',
    })
    expect(wave?.intro).toEqual([
      'This picture is called The Great Wave.',
      'Hokusai is a Japanese artist.',
      'It is a woodblock print.',
      'It is from about 1830.',
      'Mount Fuji is small in the wave.',
    ])
    expect(wave?.description).toEqual([
      'Bức tranh này có tên Under the Wave off Kanagawa (The Great Wave), của họa sĩ Nhật Bản Katsushika Hokusai (1760–1849).',
      'Đây là tranh khắc gỗ, được làm vào khoảng năm 1830–32.',
      'Tranh thuộc loạt Thirty-six Views of Mount Fuji (Ba mươi sáu cảnh núi Phú Sĩ), và núi Phú Sĩ hiện lên nhỏ bé bên trong con sóng.',
      'Tranh dùng màu xanh chàm và xanh Phổ (Prussian blue), và được cho là đã truyền cảm hứng cho bản nhạc La Mer của Debussy và tác phẩm Der Berg của Rilke.',
    ])
    expect(wave?.commentary.takeaway).toBe(
      'Trước một con sóng lớn, hãy cúi thấp, đi cùng nhau, và nhớ rằng phía xa vẫn có một điểm tựa vững chãi.',
    )
  })

  it('keeps the existing lesson (and its order) and ignores its legacy seriesId', () => {
    const lesson = catalog.lessons.find((l) => l.id === 'voa-l01-welcome')
    expect(lesson).toBeDefined()
    expect(lesson && 'seriesId' in lesson).toBe(false)
    expect(lesson?.order).toBe(1)
  })
})
