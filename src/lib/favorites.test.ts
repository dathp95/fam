import { describe, expect, it } from 'vitest'
import { EMPTY_FAVORITES, favoritesFirst, parseFavorites, seedStarred, toggleFolder, toggleLesson, toggleWord } from './favorites.ts'

describe('favorites', () => {
  it('parses safely', () => {
    expect(parseFavorites(null)).toEqual(EMPTY_FAVORITES)
    expect(parseFavorites('nope')).toEqual(EMPTY_FAVORITES)
    expect(parseFavorites('[1]')).toEqual(EMPTY_FAVORITES)
    expect(parseFavorites('{"folders":["A",1,"A",""],"lessons":"x"}')).toEqual({ folders: ['A'], lessons: [], words: [] })
  })
  it('toggles on and off', () => {
    const on = toggleFolder(EMPTY_FAVORITES, 'Redo 1')
    expect(on.folders).toEqual(['Redo 1'])
    expect(toggleFolder(on, 'Redo 1').folders).toEqual([])
    expect(toggleLesson(on, 'a').lessons).toEqual(['a'])
  })
  it('puts favourites first and keeps the order inside each part', () => {
    expect(favoritesFirst(['a', 'b', 'c', 'd'], (x) => x === 'c' || x === 'b')).toEqual(['b', 'c', 'a', 'd'])
  })
  it('stars a word by its lower-case form and unstars it again', () => {
    const on = toggleWord(EMPTY_FAVORITES, ' Routine ')
    expect(on.words).toEqual(['routine'])
    expect(toggleWord(on, 'routine').words).toEqual([])
    expect(parseFavorites('{"words":["a","a",1]}').words).toEqual(['a'])
  })
  it('stars the words a lesson marked once, and does not bring back one the learner un-starred', () => {
    const first = seedStarred(EMPTY_FAVORITES, ['Routine', 'habit'], [])
    expect(first.favorites.words).toEqual(['routine', 'habit'])
    const unstarred = toggleWord(first.favorites, 'routine')
    const again = seedStarred(unstarred, ['Routine', 'habit', 'goal'], first.seeded)
    expect(again.favorites.words).toEqual(['habit', 'goal'])
    expect(seedStarred(again.favorites, ['goal'], again.seeded).seeded).toBe(again.seeded)
  })
})
