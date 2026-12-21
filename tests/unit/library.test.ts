import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openDatabase, type Db } from '../../src/main/db/connection'
import {
  createFolder,
  deleteFolder,
  getLibrary,
  organizeNote,
  updateFolder
} from '../../src/main/db/library'
import { createNote, deleteNote, getNote, listNotes } from '../../src/main/db/notes'
import { restoreNote } from '../../src/main/db/trash'

let db: Db
beforeEach(() => {
  db = openDatabase(':memory:')
})
afterEach(() => db.close())

const titles = (opts = {}) => listNotes(db, opts).map((n) => n.title)
const folder = (name: string, parentId: string | null = null) =>
  createFolder(db, { name, parentId }).id

describe('folders', () => {
  it('keeps pages and subfolders when a folder is deleted', () => {
    const top = folder('Top')
    const mid = folder('Mid', top)
    const leaf = folder('Leaf', mid)
    const { id } = createNote(db, 'Page')
    organizeNote(db, { id, folderId: mid })

    deleteFolder(db, mid)
    expect(getNote(db, id).folderId).toBe(top)
    expect(getLibrary(db).folders.find((f) => f.id === leaf)?.parentId).toBe(top)

    deleteFolder(db, top)
    expect(getNote(db, id).folderId).toBeNull()
    expect(titles()).toEqual(['Page'])
  })

  it('refuses to put a folder inside itself or its own subfolder', () => {
    const a = folder('A')
    const b = folder('B', a)
    for (const parentId of [a, b]) {
      expect(() => updateFolder(db, { id: a, name: 'A', parentId })).toThrow('inside itself')
    }
  })
})

describe('organizing pages', () => {
  it('files and tags without changing the revision or edit time', () => {
    const made = createNote(db, 'Page', 5)
    organizeNote(db, { id: made.id, tags: ['Ideas', 'ideas', 'art'], isPinned: true })
    expect(getNote(db, made.id)).toMatchObject({
      tags: ['art', 'Ideas'],
      isPinned: true,
      revision: 1,
      updatedAt: 5
    })
  })

  it('filters by folder and tag, and keeps archived pages apart', () => {
    const f = folder('F')
    const a = createNote(db, 'a', 1).id
    createNote(db, 'b', 2)
    const c = createNote(db, 'c', 3).id
    organizeNote(db, { id: a, folderId: f, tags: ['x'] })
    organizeNote(db, { id: c, isArchived: true })
    const tagId = getLibrary(db).tags[0]!.id

    expect(titles()).toEqual(['b', 'a'])
    expect(titles({ archived: true })).toEqual(['c'])
    expect(titles({ folderId: f })).toEqual(['a'])
    expect(titles({ folderId: null })).toEqual(['b'])
    expect(titles({ tagId })).toEqual(['a'])
  })

  it('sorts as asked, with pinned pages first', () => {
    createNote(db, 'beta', 1)
    createNote(db, 'Alpha', 2)
    const pinned = createNote(db, 'zed', 3).id
    createNote(db, '', 4)
    organizeNote(db, { id: pinned, isPinned: true })
    expect(titles({ sort: 'title' })).toEqual(['zed', 'Alpha', 'beta', ''])
    expect(titles({ sort: 'created' })).toEqual(['zed', '', 'Alpha', 'beta'])
  })

  it('keeps folder and tags through Trash, and hides tags only in the Trash', () => {
    const f = folder('F')
    const { id } = createNote(db, 'Page')
    organizeNote(db, { id, folderId: f, tags: ['x'] })
    deleteNote(db, id)
    expect(getLibrary(db).tags).toEqual([])
    restoreNote(db, id)
    expect(getNote(db, id)).toMatchObject({ folderId: f, tags: ['x'] })
  })
})
