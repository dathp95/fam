import { describe, expect, it } from 'vitest'
import { EMPTY_FAVORITES, favoritesFirst, parseFavorites, toggleFolder, toggleLesson, toggleWord } from './favorites.ts'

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
})
