import { describe, expect, it } from 'vitest'
import { PLAIN_THEME_ID, type NoteStyle } from '../../src/shared/model/noteStyle'
import type { UserTheme } from '../../src/shared/model/userTheme'
import {
  NO_PRESETS,
  favoriteAesthetics,
  favoriteIdSet,
  isFavoriteTheme,
  pagesUsing,
  suggestPresetName,
  withFavorite,
  withTheme,
  withoutTheme
} from '../../src/renderer/src/features/presets/presetsState'

const theme = (id: string, name: string): UserTheme => ({
  id,
  name,
  basedOn: null,
  tokens: {},
  isFavorite: false,
  createdAt: 1,
  updatedAt: 1
})

describe('preset list helpers', () => {
  it('puts a new preset first and never duplicates an id', () => {
    const a = theme('user.a', 'A')
    const b = theme('user.b', 'B')
    let d = withTheme(withTheme(NO_PRESETS, a), b)
    expect(d.themes.map((t) => t.id)).toEqual(['user.b', 'user.a'])
    d = withTheme(d, { ...a, name: 'A2' })
    expect(d.themes.map((t) => t.name)).toEqual(['A2', 'B'])
  })

  it('removes a preset and leaves the rest (and the favorites) alone', () => {
    const d = withoutTheme(
      { themes: [theme('user.a', 'A'), theme('user.b', 'B')], favoriteBuiltIns: ['forest'] },
      'user.a'
    )
    expect(d.themes.map((t) => t.id)).toEqual(['user.b'])
    expect(d.favoriteBuiltIns).toEqual(['forest'])
    expect(withoutTheme(d, 'user.ghost')).toEqual(d)
  })

  it('counts the pages that use a preset', () => {
    const notes = [
      { themeId: 'user.a' },
      { themeId: 'forest' },
      { themeId: 'user.a' },
      { themeId: PLAIN_THEME_ID }
    ]
    expect(pagesUsing(notes, 'user.a')).toBe(2)
    expect(pagesUsing(notes, 'user.none')).toBe(0)
  })
})

describe('suggestPresetName', () => {
  const forest: NoteStyle = { themeId: 'forest', overrides: {} }

  it('names a preset after the aesthetic it starts from, or plain paper', () => {
    expect(suggestPresetName(forest, [])).toBe('My Forest Aesthetic')
    expect(suggestPresetName({ themeId: PLAIN_THEME_ID, overrides: {} }, [])).toBe('My plain paper')
    expect(suggestPresetName({ themeId: 'gone-aesthetic', overrides: {} }, [])).toBe('My preset')
  })

  it('numbers the name when it is taken (ignoring case and spacing)', () => {
    const one = [theme('user.1', ' my forest aesthetic ')]
    expect(suggestPresetName(forest, one)).toBe('My Forest Aesthetic 2')
    const two = [...one, theme('user.2', 'My Forest Aesthetic 2')]
    expect(suggestPresetName(forest, two)).toBe('My Forest Aesthetic 3')
  })

  it('names a page that uses a saved preset after it, and stays within the length limit', () => {
    const night = theme('user.n', 'Night shift')
    expect(suggestPresetName({ themeId: 'user.n', overrides: {} }, [night])).toBe('My Night shift')
    const long = theme('user.l', 'x'.repeat(60))
    const name = suggestPresetName({ themeId: 'user.l', overrides: {} }, [long])
    expect(name.length).toBeLessThanOrEqual(60)
    const again = suggestPresetName({ themeId: 'user.l', overrides: {} }, [
      long,
      theme('user.m', name)
    ])
    expect(again.length).toBeLessThanOrEqual(60)
    expect(again).not.toBe(name)
  })
})

describe('favorite aesthetics', () => {
  const catalog = [
    { id: 'cosmic-muse', name: 'Cosmic Muse' },
    { id: 'forest', name: 'Forest Aesthetic' },
    { id: 'y2k', name: 'Y2K' }
  ]
  const mine = (id: string, name: string, isFavorite: boolean): UserTheme => ({
    ...theme(id, name),
    isFavorite
  })

  it('ribbons and un-ribbons a built-in aesthetic, keeping the slugs sorted and unique', () => {
    let d = withFavorite(NO_PRESETS, 'y2k', true)
    d = withFavorite(d, 'cosmic-muse', true)
    d = withFavorite(d, 'cosmic-muse', true) // idempotent
    expect(d.favoriteBuiltIns).toEqual(['cosmic-muse', 'y2k'])
    d = withFavorite(d, 'y2k', false)
    d = withFavorite(d, 'forest', false) // never favorited: no change
    expect(d.favoriteBuiltIns).toEqual(['cosmic-muse'])
  })

  it('ribbons a saved preset on the preset itself, not in the built-in list', () => {
    const base = {
      themes: [mine('user.a', 'A', false), mine('user.b', 'B', false)],
      favoriteBuiltIns: []
    }
    const d = withFavorite(base, 'user.b', true)
    expect(d.themes.map((t) => t.isFavorite)).toEqual([false, true])
    expect(d.favoriteBuiltIns).toEqual([])
    expect(withFavorite(d, 'user.b', false).themes[1]?.isFavorite).toBe(false)
  })

  it('knows what is a favorite, whichever kind it is', () => {
    const d = {
      themes: [mine('user.a', 'A', true), mine('user.b', 'B', false)],
      favoriteBuiltIns: ['forest']
    }
    expect(isFavoriteTheme(d, 'forest')).toBe(true)
    expect(isFavoriteTheme(d, 'user.a')).toBe(true)
    expect(isFavoriteTheme(d, 'user.b')).toBe(false)
    expect(isFavoriteTheme(d, 'y2k')).toBe(false)
    expect([...favoriteIdSet(d)].sort()).toEqual(['forest', 'user.a'])
  })

  it('lists built-ins in shelf order, then the person’s own, and drops retired slugs', () => {
    const d = {
      themes: [
        mine('user.new', 'New', true),
        mine('user.old', 'Old', true),
        mine('user.x', 'X', false)
      ],
      favoriteBuiltIns: ['y2k', 'retired-aesthetic', 'cosmic-muse']
    }
    expect(favoriteAesthetics(d, catalog)).toEqual([
      { id: 'cosmic-muse', name: 'Cosmic Muse', saved: false },
      { id: 'y2k', name: 'Y2K', saved: false },
      { id: 'user.new', name: 'New', saved: true },
      { id: 'user.old', name: 'Old', saved: true }
    ])
    expect(favoriteAesthetics(NO_PRESETS, catalog)).toEqual([])
  })

  it('deleting a favorited preset takes it out of the favorites too', () => {
    const d = { themes: [mine('user.a', 'A', true)], favoriteBuiltIns: ['forest'] }
    const after = withoutTheme(d, 'user.a')
    expect(favoriteAesthetics(after, catalog)).toEqual([
      { id: 'forest', name: 'Forest Aesthetic', saved: false }
    ])
    expect(isFavoriteTheme(after, 'user.a')).toBe(false)
  })
})
