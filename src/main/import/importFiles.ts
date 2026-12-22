import { closeSync, openSync, readSync, statSync } from 'node:fs'
import { basename, extname } from 'node:path'
import { IMPORT_EXTENSIONS, IMPORT_LIMITS, type ImportFilesResponse } from '@shared/model/importPages'
import { parseMarkdown, parsePlainText, type ParsedPage } from '@shared/import/markdown'
import { validateNoteDoc } from '@shared/model/noteDoc'
import type { Db } from '../db/connection'
import { importFolderName, insertPages, type NewPage } from './insert'
import { readFileSync } from 'node:fs'

type Done = Extract<ImportFilesResponse, { canceled: false }>

function decode(bytes: Buffer): string | null {
  if (bytes.subarray(0, 8192).includes(0)) return null // a binary file, not text
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes) // older Windows text files
  }
}

function peekIsFile(path: string): boolean {
  try {
    const fd = openSync(path, 'r')
    readSync(fd, Buffer.alloc(1), 0, 1, 0)
    closeSync(fd)
    return statSync(path).isFile()
  } catch {
    return false
  }
}

/** Import text and Markdown files as new pages in one new folder. Files that cannot be read are listed, never fatal. */
export function importTextFiles(db: Db, files: readonly string[], now: number = Date.now()): Done {
  const skipped: Done['skipped'] = []
  const parsed: { page: ParsedPage; name: string }[] = []
  const unique = [...new Set(files)]
  for (const [n, path] of unique.entries()) {
    const name = basename(path)
    if (n >= IMPORT_LIMITS.maxFiles) {
      skipped.push({ name, reason: `Only ${IMPORT_LIMITS.maxFiles} files can be imported at once.` })
      continue
    }
    const ext = extname(name).slice(1).toLowerCase()
    if (!(IMPORT_EXTENSIONS as readonly string[]).includes(ext)) {
      skipped.push({ name, reason: 'Only .md, .markdown and .txt files can be imported.' })
      continue
    }
    if (!peekIsFile(path)) {
      skipped.push({ name, reason: 'This file could not be opened.' })
      continue
    }
    if (statSync(path).size > IMPORT_LIMITS.maxFileBytes) {
      skipped.push({ name, reason: 'This file is larger than 5 MB.' })
      continue
    }
    const text = decode(readFileSync(path))
    if (text === null) {
      skipped.push({ name, reason: 'This does not look like a text file.' })
      continue
    }
    const stem = name.slice(0, name.length - ext.length - 1)
    const page = ext === 'txt' || ext === 'text' ? parsePlainText(text, stem) : parseMarkdown(text, stem)
    if (validateNoteDoc(page.doc) !== null) {
      skipped.push({ name, reason: 'This file could not be turned into a page.' })
      continue
    }
    parsed.push({ page, name })
  }

  const folderName = parsed.length > 0 ? importFolderName('Imported', now) : null
  const pages: NewPage[] = parsed.map((p) => ({ title: p.page.title, doc: p.page.doc }))
  const result = insertPages(db, pages, folderName ?? '', now)
  return {
    canceled: false,
    folderName,
    imported: parsed.map((p, i) => ({ id: result.ids[i]!, title: p.page.title, notes: p.page.notes })),
    skipped
  }
}
